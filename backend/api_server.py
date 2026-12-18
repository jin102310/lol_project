from contextlib import asynccontextmanager
import logging
import math
import os
from pathlib import Path
from typing import Literal

from champion_ko import to_korean_champion_name
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import joblib
import numpy as np
import pandas as pd
from pydantic import BaseModel, Field, field_validator
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sqlalchemy import create_engine, text

logger = logging.getLogger("uvicorn.error")

ORPHAN_QUERIES = {
    "orphan_match_rank": """
        SELECT COUNT(*) AS cnt
        FROM match_tbl m
        LEFT JOIN rank_tbl r ON m.rank_fk = r.rank_id
        WHERE r.rank_id IS NULL
    """,
    "orphan_team_match": """
        SELECT COUNT(*) AS cnt
        FROM team_match_tbl t
        LEFT JOIN match_tbl m ON t.match_fk = m.match_id
        WHERE m.match_id IS NULL
    """,
    "orphan_stats_sm": """
        SELECT COUNT(*) AS cnt
        FROM match_stats_tbl s
        LEFT JOIN summoner_match_tbl sm ON s.summoner_match_fk = sm.summoner_match_id
        WHERE sm.summoner_match_id IS NULL
    """,
}

CATEGORICAL_FEATURES = ["RankName", "patch_major"]
SIDE_NUMERIC_FEATURES = [
    "duration_min",
    "kill_diff",
    "tower_diff",
    "dragon_diff",
    "baron_diff",
    "herald_diff",
    "voidgrub_diff",
    "kills_per_min",
    "avg_gold_per_min",
    "avg_cs_per_min",
    "avg_kda_ratio",
    "avg_vision_score",
]

DIFF_KEYS = [
    "kill_diff",
    "tower_diff",
    "dragon_diff",
    "baron_diff",
    "herald_diff",
    "voidgrub_diff",
]

# 경기 전 밴픽/조합 시뮬레이션용 상수
BLUE_SLOTS = ["b1_champ", "b2_champ", "b3_champ", "b4_champ", "b5_champ"]
RED_SLOTS = ["r1_champ", "r2_champ", "r3_champ", "r4_champ", "r5_champ"]
ALL_DRAFT_SLOTS = BLUE_SLOTS + RED_SLOTS

CHAMP_STAT_COLS = [
    "attack_rating",
    "defense_rating",
    "magic_rating",
    "difficulty_rating",
    "hp",
    "hp_per_level",
    "mp",
    "movespeed",
    "armor",
    "spellblock",
    "attack_damage",
    "attack_speed_base",
]
CHAMP_ROLES = ["Fighter", "Mage", "Marksman", "Tank", "Support", "Assassin"]


def get_project_root() -> Path:
  """backend/api_server.py 기준 상위 프로젝트 루트(lol_project) 반환"""
  here = Path(__file__).resolve().parent
  return (
      here.parent
      if (here.parent / "models").exists()
      or (here.parent / "src").exists()
      or (here.parent / ".env").exists()
      else here
  )


ROOT_DIR = get_project_root()
load_dotenv(ROOT_DIR / ".env")

DB_URL = os.getenv("LOL_DB_URL", "").strip()
if not DB_URL:
  raise RuntimeError(
      "LOL_DB_URL 환경 변수가 설정되지 않았습니다. 프로젝트 루트의 .env 파일을"
      " 확인하세요."
  )

ENGINE = create_engine(DB_URL, pool_pre_ping=True)


def resolve_default_model_path(root: Path) -> Path:
  model_candidates = [
      root / "models" / "lol_dual_win_predictor_local.joblib",
      root / "models" / "lol_red_win_predictor_local.joblib",
      root / "models" / "lol_dual_win_predictor.joblib",
      root / "lol_dual_win_predictor.joblib",
  ]
  return next(
      (p for p in model_candidates if p.exists()),
      root / "models" / "lol_dual_win_predictor_local.joblib",
  )


def prepare_base_dataframe_from_mysql(engine=ENGINE) -> pd.DataFrame:
  """정규화된 MySQL 테이블(match_tbl, team_match_tbl, rank_tbl, summoner_match_tbl, match_stats_tbl) JOIN 및 집계"""
  query = text("""
        WITH player_agg AS (
            SELECT
                sm.match_fk,
                AVG(st.total_gold / GREATEST(m.game_duration / 60.0, 1.0)) AS avg_gold_per_min,
                AVG(st.minions_killed / GREATEST(m.game_duration / 60.0, 1.0)) AS avg_cs_per_min,
                AVG((st.kills + st.assists) / GREATEST(st.deaths, 1)) AS avg_kda_ratio,
                AVG(st.vision_score) AS avg_vision_score
            FROM summoner_match_tbl sm
            INNER JOIN match_stats_tbl st
                ON sm.summoner_match_id = st.summoner_match_fk
            INNER JOIN match_tbl m
                ON sm.match_fk = m.match_id
            WHERE m.game_duration >= 180
            GROUP BY sm.match_fk
        )
        SELECT
            m.match_id AS MatchId,
            m.game_duration AS GameDuration,
            m.patch AS Patch,
            COALESCE(r.rank_name, 'Diamond') AS RankName,
            tm.red_win AS RedWin,
            tm.blue_kills AS BlueKills,
            tm.red_kills AS RedKills,
            tm.red_tower_kills AS RedTowerKills,
            tm.blue_tower_kills AS BlueTowerKills,
            tm.red_dragon_kills AS RedDragonKills,
            tm.blue_dragon_kills AS BlueDragonKills,
            tm.red_baron_kills AS RedBaronKills,
            tm.blue_baron_kills AS BlueBaronKills,
            tm.red_rift_herald_kills AS RedRiftHeraldKills,
            tm.blue_rift_herald_kills AS BlueRiftHeraldKills,
            tm.red_voidgrub_kills AS RedVoidgrubKills,
            tm.blue_voidgrub_kills AS BlueVoidgrubKills,
            (m.game_duration / 60.0) AS duration_min,
            SUBSTRING_INDEX(CAST(m.patch AS CHAR), '.', 1) AS patch_major,
            ((tm.blue_kills + tm.red_kills) / GREATEST(m.game_duration / 60.0, 1.0)) AS kills_per_min,
            COALESCE(pa.avg_gold_per_min, 400.0) AS avg_gold_per_min,
            COALESCE(pa.avg_cs_per_min, 6.0) AS avg_cs_per_min,
            COALESCE(pa.avg_kda_ratio, 2.8) AS avg_kda_ratio,
            COALESCE(pa.avg_vision_score, 25.0) AS avg_vision_score
        FROM match_tbl m
        INNER JOIN team_match_tbl tm
            ON m.match_id = tm.match_fk
        LEFT JOIN rank_tbl r
            ON m.rank_fk = r.rank_id
        LEFT JOIN player_agg pa
            ON m.match_id = pa.match_fk
        WHERE m.game_duration >= 180
    """)

  df = pd.read_sql(query, engine)
  if df.empty:
    raise ValueError(
        "MySQL 정규화 테이블(match_tbl, team_match_tbl 등)에 유효한 경기 데이터가"
        " 없습니다."
    )

  df["RankName"] = df["RankName"].fillna("Diamond").astype(str)
  df["patch_major"] = df["patch_major"].fillna("15").astype(str)
  df["RedWin"] = df["RedWin"].astype(int)
  return df


def build_side_features(
    df: pd.DataFrame, side: Literal["red", "blue"]
) -> tuple[pd.DataFrame, pd.Series]:
  out = pd.DataFrame(index=df.index)
  for col in CATEGORICAL_FEATURES:
    out[col] = df[col]

  sign = 1 if side == "red" else -1
  out["duration_min"] = df["duration_min"]
  out["kill_diff"] = sign * (df["RedKills"] - df["BlueKills"])
  out["tower_diff"] = sign * (df["RedTowerKills"] - df["BlueTowerKills"])
  out["dragon_diff"] = sign * (df["RedDragonKills"] - df["BlueDragonKills"])
  out["baron_diff"] = sign * (df["RedBaronKills"] - df["BlueBaronKills"])
  out["herald_diff"] = sign * (df["RedRiftHeraldKills"] - df["BlueRiftHeraldKills"])
  out["voidgrub_diff"] = sign * (
      df["RedVoidgrubKills"] - df["BlueVoidgrubKills"]
  )
  out["kills_per_min"] = df["kills_per_min"]
  out["avg_gold_per_min"] = df["avg_gold_per_min"]
  out["avg_cs_per_min"] = df["avg_cs_per_min"]
  out["avg_kda_ratio"] = df["avg_kda_ratio"]
  out["avg_vision_score"] = df["avg_vision_score"]

  y = df["RedWin"] if side == "red" else (1 - df["RedWin"])
  return out[CATEGORICAL_FEATURES + SIDE_NUMERIC_FEATURES], y.astype(int)


def fit_side_pipeline(X: pd.DataFrame, y: pd.Series):
  X_train, _, y_train, _ = train_test_split(
      X, y, test_size=0.2, random_state=42, stratify=y
  )
  preprocessor = ColumnTransformer(
      transformers=[
          (
              "num",
              Pipeline([
                  ("imputer", SimpleImputer(strategy="median")),
                  ("scaler", StandardScaler()),
              ]),
              SIDE_NUMERIC_FEATURES,
          ),
          (
              "cat",
              Pipeline([
                  ("imputer", SimpleImputer(strategy="most_frequent")),
                  ("onehot", OneHotEncoder(handle_unknown="ignore")),
              ]),
              CATEGORICAL_FEATURES,
          ),
      ]
  )
  pipe = Pipeline([
      ("preprocessor", preprocessor),
      (
          "classifier",
          RandomForestClassifier(
              n_estimators=200,
              max_depth=12,
              min_samples_leaf=5,
              random_state=42,
              n_jobs=-1,
          ),
      ),
  ])
  pipe.fit(X_train, y_train)
  medians = X_train[SIDE_NUMERIC_FEATURES].median().to_dict()
  return pipe, medians


def train_dual_models(df: pd.DataFrame) -> dict:
  X_red, y_red = build_side_features(df, "red")
  red_model, red_medians = fit_side_pipeline(X_red, y_red)

  X_blue, y_blue = build_side_features(df, "blue")
  blue_model, blue_medians = fit_side_pipeline(X_blue, y_blue)

  return {
      "red_model": red_model,
      "red_medians": red_medians,
      "blue_model": blue_model,
      "blue_medians": blue_medians,
  }


def _compute_smoothed_champ_winrate(
    team_df: pd.DataFrame, prior_weight: float = 30.0
) -> dict[int, float]:
  """팀 조합 테이블 기준 챔피언별 스무딩 승률 계산"""
  rows = []
  for col in BLUE_SLOTS:
    if col in team_df.columns:
      rows.append(
          team_df[[col, "blue_win"]].rename(
              columns={col: "champion_id", "blue_win": "win"}
          )
      )
  for col in RED_SLOTS:
    if col in team_df.columns:
      rows.append(
          team_df[[col, "red_win"]].rename(
              columns={col: "champion_id", "red_win": "win"}
          )
      )
  if not rows:
    return {}

  long_df = pd.concat(rows, ignore_index=True)
  long_df["champion_id"] = pd.to_numeric(
      long_df["champion_id"], errors="coerce"
  )
  long_df = long_df.dropna(subset=["champion_id"])
  long_df["champion_id"] = long_df["champion_id"].astype(int)

  agg = long_df.groupby("champion_id")["win"].agg(["count", "mean"])
  global_wr = float(long_df["win"].mean()) if len(long_df) > 0 else 0.5
  smoothed = (agg["count"] * agg["mean"] + prior_weight * global_wr) / (
      agg["count"] + prior_weight
  )
  return {int(k): float(v) for k, v in smoothed.items()}


def build_draft_feature_matrix(
    team_df: pd.DataFrame,
    match_df: pd.DataFrame,
    champ_df: pd.DataFrame,
    champ_winrate: dict[int, float],
    include_target: bool = True,
) -> pd.DataFrame:
  """경기 종료 후 지표를 제외한 순수 밴픽·챔피언 메타데이터 피처 생성"""
  cols_needed = ["match_fk"] + ALL_DRAFT_SLOTS
  if include_target and "blue_win" in team_df.columns:
    cols_needed.append("blue_win")

  base = team_df[cols_needed].merge(
      match_df[["match_id", "rank_fk"]],
      left_on="match_fk",
      right_on="match_id",
      how="inner",
  )

  champ_idx = champ_df.drop_duplicates(subset=["champion_id"]).set_index(
      "champion_id"
  )
  out = pd.DataFrame(index=base.index)
  out["rank_fk"] = (
      pd.to_numeric(base["rank_fk"], errors="coerce").fillna(0).astype(int)
  )

  if include_target and "blue_win" in base.columns:
    out["target_blue_win"] = (
        pd.to_numeric(base["blue_win"], errors="coerce").fillna(0).astype(int)
    )

  for side, slots in [("blue", BLUE_SLOTS), ("red", RED_SLOTS)]:
    wr_mat = np.column_stack(
        [base[c].map(champ_winrate).fillna(0.5).to_numpy() for c in slots]
    )
    out[f"{side}_mean_wr"] = wr_mat.mean(axis=1)

    for stat in CHAMP_STAT_COLS:
      if stat in champ_idx.columns:
        s_map = pd.to_numeric(champ_idx[stat], errors="coerce").fillna(0.0)
        mat = np.column_stack(
            [base[c].map(s_map).fillna(0.0).to_numpy() for c in slots]
        )
        out[f"{side}_{stat}_mean"] = mat.mean(axis=1)

    if "role_primary" in champ_idx.columns:
      role_map = champ_idx["role_primary"].fillna("").astype(str)
      role_mat = np.column_stack(
          [base[c].map(role_map).fillna("").to_numpy() for c in slots]
      )
      for role in CHAMP_ROLES:
        out[f"{side}_role_{role.lower()}_cnt"] = (role_mat == role).sum(axis=1)

  out["diff_mean_wr"] = out["blue_mean_wr"] - out["red_mean_wr"]
  for stat in CHAMP_STAT_COLS:
    b_col, r_col = f"blue_{stat}_mean", f"red_{stat}_mean"
    if b_col in out.columns and r_col in out.columns:
      out[f"diff_{stat}_mean"] = out[b_col] - out[r_col]

  for role in CHAMP_ROLES:
    rl = role.lower()
    b_col, r_col = f"blue_role_{rl}_cnt", f"red_role_{rl}_cnt"
    if b_col in out.columns and r_col in out.columns:
      out[f"diff_{role.lower()}_cnt"] = out[b_col] - out[r_col]

  return out


def train_draft_model_from_mysql(engine=ENGINE) -> dict:
  """MySQL champion_tbl + team_match_tbl + match_tbl 기반 밴픽 승률 모델 학습"""
  with engine.connect() as conn:
    champ_df = pd.read_sql("SELECT * FROM champion_tbl", conn)
    match_df = pd.read_sql("SELECT match_id, rank_fk FROM match_tbl", conn)
    team_df = pd.read_sql(
        f"SELECT match_fk, blue_win, red_win, {', '.join(ALL_DRAFT_SLOTS)}"
        " FROM team_match_tbl",
        conn,
    )

  if champ_df.empty or team_df.empty:
    return {
        "draft_model": None,
        "draft_feature_cols": [],
        "champ_winrate": {},
        "champ_df": champ_df,
        "champions": [],
    }

  champ_winrate = _compute_smoothed_champ_winrate(team_df, prior_weight=30.0)
  feat_df = build_draft_feature_matrix(
      team_df, match_df, champ_df, champ_winrate, include_target=True
  )
  feature_cols = [c for c in feat_df.columns if c != "target_blue_win"]
  X = feat_df[feature_cols]
  y = feat_df["target_blue_win"]

  X_train, _, y_train, _ = train_test_split(
      X, y, test_size=0.2, random_state=42, stratify=y
  )
  draft_model = HistGradientBoostingClassifier(
      max_iter=180,
      learning_rate=0.05,
      max_depth=6,
      random_state=42,
  )
  draft_model.fit(X_train, y_train)

  champions_list = []
  for _, row in champ_df.iterrows():
    cid = int(row["champion_id"])
    raw_name = str(row.get("champion_name", cid))
    champions_list.append({
        "champion_id": cid,
        "champion_name": to_korean_champion_name(raw_name),
        "champion_name_en": raw_name,
        "champion_key": str(row.get("champion_key", "")),
        "role_primary": str(row.get("role_primary", "")),
        "role_secondary": str(row.get("role_secondary", "")),
        "win_rate": round(champ_winrate.get(cid, 0.5) * 100.0, 2),
    })

  champions_list.sort(key=lambda x: x["champion_name"])

  return {
      "draft_model": draft_model,
      "draft_feature_cols": feature_cols,
      "champ_winrate": champ_winrate,
      "champ_df": champ_df,
      "champions": champions_list,
  }


def load_dual_models(model_path_str: str, root: Path):
  model_path = Path(model_path_str)
  if not model_path.is_absolute():
    model_path = root / model_path

  if model_path.exists():
    try:
      bundle = joblib.load(model_path)
      if isinstance(bundle, dict) and "red_model" in bundle:
        if "blue_model" not in bundle or "blue_medians" not in bundle:
          df = prepare_base_dataframe_from_mysql(ENGINE)
          X_blue, y_blue = build_side_features(df, "blue")
          blue_model, blue_medians = fit_side_pipeline(X_blue, y_blue)
          bundle["blue_model"] = blue_model
          bundle["blue_medians"] = blue_medians

        if "draft_model" not in bundle or "champions" not in bundle:
          draft_pack = train_draft_model_from_mysql(ENGINE)
          bundle.update(draft_pack)

        return bundle, f"저장된 모델 로드 ({model_path.name})", False
    except Exception as exc:
      df = prepare_base_dataframe_from_mysql(ENGINE)
      bundle = train_dual_models(df)
      bundle.update(train_draft_model_from_mysql(ENGINE))
      return (
          bundle,
          f"모델 호환성 감지로 MySQL 기반 재학습 ({type(exc).__name__})",
          True,
      )

  df = prepare_base_dataframe_from_mysql(ENGINE)
  bundle = train_dual_models(df)
  bundle.update(train_draft_model_from_mysql(ENGINE))
  return bundle, "MySQL 정규화 테이블(JOIN·집계) 기반 모델 학습 완료", True


def save_local_compatible_bundle(root: Path, bundle: dict) -> Path:
  models_dir = root / "models"
  models_dir.mkdir(parents=True, exist_ok=True)
  save_path = models_dir / "lol_dual_win_predictor_local.joblib"
  payload = {
      "red_model": bundle["red_model"],
      "red_medians": bundle.get("red_medians", {}),
      "blue_model": bundle["blue_model"],
      "blue_medians": bundle.get("blue_medians", {}),
      "draft_model": bundle.get("draft_model"),
      "draft_feature_cols": bundle.get("draft_feature_cols", []),
      "champ_winrate": bundle.get("champ_winrate", {}),
      "champ_df": bundle.get("champ_df"),
      "champions": bundle.get("champions", []),
      "categorical_features": CATEGORICAL_FEATURES,
      "side_numeric_features": SIDE_NUMERIC_FEATURES,
  }
  joblib.dump(payload, save_path)
  return save_path


def invert_diff_state(state: dict) -> dict:
  flipped = dict(state)
  for key in DIFF_KEYS:
    flipped[key] = -flipped[key]
  return flipped


def predict_side_win_prob(model, state: dict) -> float:
  row = pd.DataFrame([{
      **{c: state[c] for c in CATEGORICAL_FEATURES},
      **{n: state[n] for n in SIDE_NUMERIC_FEATURES},
  }])
  return float(model.predict_proba(row)[0, 1])


def _clamp_prob(p: float, eps: float = 1e-4) -> float:
  return max(eps, min(1.0 - eps, float(p)))


def _prob_to_logit(p: float) -> float:
  cp = _clamp_prob(p)
  return math.log(cp / (1.0 - cp))


def _logit_to_prob(z: float) -> float:
  z_clamped = max(-20.0, min(20.0, float(z)))
  return 1.0 / (1.0 + math.exp(-z_clamped))


def _resolve_draft_blue_prob(
    current: dict,
    side: Literal["red", "blue"],
    bundle: dict,
) -> float | None:
  """연동된 draft_win_rate 또는 draft 조합으로 BLUE 기준 사전 승률(0~1) 산출"""
  raw_wr = current.get("draft_win_rate")
  if raw_wr is not None:
    try:
      selected_p = _clamp_prob(float(raw_wr) / 100.0)
      return selected_p if side == "blue" else (1.0 - selected_p)
    except (TypeError, ValueError):
      pass

  draft = current.get("draft")
  draft_model = bundle.get("draft_model")
  champ_df = bundle.get("champ_df")
  champ_winrate = bundle.get("champ_winrate", {})
  feature_cols = bundle.get("draft_feature_cols", [])

  if (
      isinstance(draft, dict)
      and all(slot in draft and draft[slot] for slot in ALL_DRAFT_SLOTS)
      and draft_model is not None
      and champ_df is not None
      and feature_cols
  ):
    m_df = pd.DataFrame([{"match_id": "SIM_LINKED", "rank_fk": 0}])
    row = {slot: int(draft[slot]) for slot in ALL_DRAFT_SLOTS}
    row["match_fk"] = "SIM_LINKED"
    feat = build_draft_feature_matrix(
        pd.DataFrame([row]), m_df, champ_df, champ_winrate, include_target=False
    )[feature_cols]
    return _clamp_prob(float(draft_model.predict_proba(feat)[0, 1]))

  return None


def _blend_with_draft_prob(
    ingame_prob: float,
    draft_prob: float,
    current: dict,
) -> float:
  """인게임 지표가 0에 가까울수록 밴픽 가중치를 높이고, 격차가 커질수록 인게임 비중을 높임"""
  in_game_signal = (
      abs(float(current.get("kill_diff", 0))) * 0.04
      + abs(float(current.get("tower_diff", 0))) * 0.08
      + abs(float(current.get("dragon_diff", 0))) * 0.05
      + abs(float(current.get("avg_gold_per_min", 0))) / 400.0
  )
  draft_weight = max(0.12, min(0.65, 0.60 - min(0.48, in_game_signal * 0.22)))
  blended_logit = (1.0 - draft_weight) * _prob_to_logit(
      ingame_prob
  ) + draft_weight * _prob_to_logit(draft_prob)
  return _clamp_prob(_logit_to_prob(blended_logit))


class MatchStateInput(BaseModel):
  RankName: str = "Diamond"
  patch_major: str = "15"
  duration_min: float = 0.0
  kill_diff: int = 0
  tower_diff: int = 0
  dragon_diff: int = 0
  baron_diff: int = 0
  herald_diff: int = 0
  voidgrub_diff: int = 0
  kills_per_min: float = 0.0
  avg_gold_per_min: float = 0.0
  avg_cs_per_min: float = 0.0
  avg_kda_ratio: float = 0.0
  avg_vision_score: float = 0.0

  # 4번 탭 -> 1번 탭 연동 데이터 (선택)
  draft: dict[str, int] | None = None
  bans: dict[str, int] | None = None
  draft_win_rate: float | None = None

  @field_validator("patch_major", mode="before")
  @classmethod
  def default_patch_major(cls, v):
    return "15" if v is None or str(v).strip() == "" else str(v)


class ComboFlags(BaseModel):
  dragon: bool = False
  tower: bool = False
  grub: bool = False
  gold: bool = False
  vision: bool = False
  kill: bool = False


class SimulateRequest(BaseModel):
  side: Literal["red", "blue"] = "red"
  state: MatchStateInput
  combo: ComboFlags = Field(default_factory=ComboFlags)
  data_dir: str | None = None
  model_path: str | None = None


class SaveModelRequest(BaseModel):
  data_dir: str | None = None
  model_path: str | None = None


class DraftCompositionInput(BaseModel):
  b1_champ: int
  b2_champ: int
  b3_champ: int
  b4_champ: int
  b5_champ: int
  r1_champ: int
  r2_champ: int
  r3_champ: int
  r4_champ: int
  r5_champ: int


class DraftSimulateRequest(BaseModel):
  side: Literal["blue", "red"] = "blue"
  rank_fk: int = 0
  draft: DraftCompositionInput
  swap_slot: str = "b1_champ"
  top_n: int = 10
  model_path: str | None = None


DEFAULT_MODEL_PATH = resolve_default_model_path(ROOT_DIR)
BUNDLE_CACHE: dict = {"bundle": None, "status": "", "is_local": False, "key": None}


def get_cached_bundle(model_path_str: str | None):
  m_str = model_path_str or str(DEFAULT_MODEL_PATH)
  cache_key = ("mysql_normalized", m_str)
  if BUNDLE_CACHE["bundle"] is None or BUNDLE_CACHE["key"] != cache_key:
    try:
      bundle, status, is_local = load_dual_models(m_str, ROOT_DIR)
    except Exception as exc:
      raise HTTPException(status_code=400, detail=str(exc)) from exc
    BUNDLE_CACHE["bundle"] = bundle
    BUNDLE_CACHE["status"] = status
    BUNDLE_CACHE["is_local"] = is_local
    BUNDLE_CACHE["key"] = cache_key
  return (
      BUNDLE_CACHE["bundle"],
      BUNDLE_CACHE["status"],
      BUNDLE_CACHE["is_local"],
      m_str,
  )


def warm_up_startup_cache() -> None:
  """서버 시작 시 모델 번들과 챔피언 데이터를 캐시에 선로딩"""
  try:
    bundle, status, _, _ = get_cached_bundle(None)
    champ_cnt = len(bundle.get("champions") or [])
    logger.info("캐시 워밍업 완료 (%s, 챔피언 %d개)", status, champ_cnt)
  except Exception as exc:
    logger.warning("시작 시 캐시 워밍업 건너뜀: %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
  warm_up_startup_cache()
  yield


app = FastAPI(
    title="LoL Red/Blue Win Simulator API (MySQL Normalized)",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
  bundle, status, is_local, m_str = get_cached_bundle(None)
  return {
      "ok": True,
      "project_root": str(ROOT_DIR),
      "data_dir": (
          "MySQL (champion_tbl, match_tbl, team_match_tbl, rank_tbl,"
          " summoner_match_tbl, match_stats_tbl)"
      ),
      "model_path": m_str,
      "model_status": status,
      "is_local_trained": is_local,
      "draft_model_ready": bundle.get("draft_model") is not None,
      "red_medians": bundle.get("red_medians", {}),
      "blue_medians": bundle.get("blue_medians", {}),
  }


@app.get("/api/champions")
def get_champions(model_path: str | None = None):
  bundle, _, _, _ = get_cached_bundle(model_path)
  champs = bundle.get("champions")
  if not champs:
    with ENGINE.connect() as conn:
      df = pd.read_sql("SELECT * FROM champion_tbl", conn)
    champs = [
        {
            "champion_id": int(r["champion_id"]),
            "champion_name": to_korean_champion_name(
                str(r.get("champion_name", r["champion_id"]))
            ),
            "champion_name_en": str(r.get("champion_name", r["champion_id"])),
            "champion_key": str(r.get("champion_key", "")),
            "role_primary": str(r.get("role_primary", "")),
            "role_secondary": str(r.get("role_secondary", "")),
            "win_rate": 50.0,
        }
        for _, r in df.iterrows()
    ]
  else:
    champs = [
        {
            **c,
            "champion_name_en": c.get(
                "champion_name_en", c.get("champion_name", "")
            ),
            "champion_name": to_korean_champion_name(
                c.get("champion_name_en") or c.get("champion_name")
            ),
        }
        for c in champs
    ]

  champs.sort(key=lambda x: x["champion_name"])
  return {"ok": True, "champions": champs}


@app.get("/api/db/orphans")
def check_db_orphans():
  try:
    orphans = {}
    with ENGINE.connect() as conn:
      for name, sql in ORPHAN_QUERIES.items():
        orphans[name] = int(conn.execute(text(sql)).scalar_one())
    return {
        "ok": True,
        "is_clean": all(v == 0 for v in orphans.values()),
        "orphans": orphans,
    }
  except Exception as exc:
    raise HTTPException(
        status_code=500, detail=f"고아 레코드 점검 실패: {exc}"
    ) from exc


@app.post("/api/save-model")
def save_model_endpoint(req: SaveModelRequest):
  bundle, status, is_local, _ = get_cached_bundle(req.model_path)
  saved_path = save_local_compatible_bundle(ROOT_DIR, bundle)
  BUNDLE_CACHE["key"] = None
  return {
      "saved_path": str(saved_path),
      "model_status": status,
      "is_local_trained": is_local,
  }


@app.post("/api/simulate")
def simulate_endpoint(req: SimulateRequest):
  bundle, status, is_local, m_str = get_cached_bundle(req.model_path)
  current = req.state.model_dump()

  if req.side == "red":
    red_state = current
    blue_state = invert_diff_state(current)
    active_model = bundle["red_model"]
  else:
    blue_state = current
    red_state = invert_diff_state(current)
    active_model = bundle["blue_model"]

  red_prob = predict_side_win_prob(bundle["red_model"], red_state)
  blue_prob = predict_side_win_prob(bundle["blue_model"], blue_state)

  draft_blue_prob = _resolve_draft_blue_prob(current, req.side, bundle)
  linked_draft_applied = draft_blue_prob is not None

  if draft_blue_prob is not None:
    blue_prob = _blend_with_draft_prob(blue_prob, draft_blue_prob, current)
    red_prob = 1.0 - blue_prob

  def eval_side_prob(state_dict: dict) -> float:
    p = predict_side_win_prob(active_model, state_dict)
    if draft_blue_prob is None:
      return p
    draft_side_p = draft_blue_prob if req.side == "blue" else (1.0 - draft_blue_prob)
    return _blend_with_draft_prob(p, draft_side_p, state_dict)

  base_prob = red_prob if req.side == "red" else blue_prob

  improvements = [
      ("킬 격차 +3", {"kill_diff": min(25, current["kill_diff"] + 3)}),
      ("포탑 격차 +1", {"tower_diff": min(11, current["tower_diff"] + 1)}),
      ("드래곤 격차 +1", {"dragon_diff": min(6, current["dragon_diff"] + 1)}),
      ("바론 격차 +1", {"baron_diff": min(4, current["baron_diff"] + 1)}),
      ("공허유충 격차 +1", {"voidgrub_diff": min(3, current["voidgrub_diff"] + 1)}),
      (
          "분당 골드 +30",
          {"avg_gold_per_min": min(650.0, current["avg_gold_per_min"] + 30.0)},
      ),
      (
          "분당 CS +0.6",
          {"avg_cs_per_min": min(10.0, current["avg_cs_per_min"] + 0.6)},
      ),
      (
          "팀 평균 KDA +0.5",
          {"avg_kda_ratio": min(8.0, current["avg_kda_ratio"] + 0.5)},
      ),
      (
          "팀 평균 시야 +5점",
          {"avg_vision_score": min(60.0, current["avg_vision_score"] + 5.0)},
      ),
  ]

  sim_items = []
  for label, delta in improvements:
    mod_state = {**current, **delta}
    new_prob = eval_side_prob(mod_state)
    sim_items.append({
        "action": label,
        "newWinRate": round(new_prob * 100.0, 2),
        "gainPp": round((new_prob - base_prob) * 100.0, 2),
    })

  sim_items.sort(key=lambda x: x["gainPp"], reverse=True)

  combo_state = dict(current)
  if req.combo.dragon:
    combo_state["dragon_diff"] = min(6, combo_state["dragon_diff"] + 1)
  if req.combo.tower:
    combo_state["tower_diff"] = min(11, combo_state["tower_diff"] + 1)
  if req.combo.grub:
    combo_state["voidgrub_diff"] = min(3, combo_state["voidgrub_diff"] + 1)
  if req.combo.gold:
    combo_state["avg_gold_per_min"] = min(
        650.0, combo_state["avg_gold_per_min"] + 30.0
    )
  if req.combo.vision:
    combo_state["avg_vision_score"] = min(
        60.0, combo_state["avg_vision_score"] + 5.0
    )
  if req.combo.kill:
    combo_state["kill_diff"] = min(25, combo_state["kill_diff"] + 3)

  combo_prob = eval_side_prob(combo_state)

  return {
      "data_dir": (
          "MySQL 정규화 테이블 (match_tbl, team_match_tbl, rank_tbl,"
          " summoner_match_tbl, match_stats_tbl)"
      ),
      "model_path": m_str,
      "model_status": status,
      "is_local_trained": is_local,
      "linkedDraftApplied": linked_draft_applied,
      "redWinRate": round(red_prob * 100.0, 2),
      "blueWinRate": round(blue_prob * 100.0, 2),
      "selectedWinRate": round(base_prob * 100.0, 2),
      "improvements": sim_items,
      "comboWinRate": round(combo_prob * 100.0, 2),
      "comboGainPp": round((combo_prob - base_prob) * 100.0, 2),
  }


@app.post("/api/simulate-draft")
def simulate_draft_endpoint(req: DraftSimulateRequest):
  if req.swap_slot not in ALL_DRAFT_SLOTS:
    raise HTTPException(
        status_code=400, detail=f"유효하지 않은 슬롯입니다: {req.swap_slot}"
    )

  bundle, _, _, _ = get_cached_bundle(req.model_path)
  draft_model = bundle.get("draft_model")
  champ_df = bundle.get("champ_df")
  champ_winrate = bundle.get("champ_winrate", {})
  feature_cols = bundle.get("draft_feature_cols", [])

  if draft_model is None or champ_df is None or not feature_cols:
    raise HTTPException(
        status_code=400,
        detail=(
            "밴픽 승률 모델이 준비되지 않았습니다. champion_tbl과 team_match_tbl"
            " 데이터를 확인하세요."
        ),
    )

  base_draft = req.draft.model_dump()
  m_df = pd.DataFrame([{"match_id": "DRAFT_SIM", "rank_fk": req.rank_fk}])

  base_row = {**base_draft, "match_fk": "DRAFT_SIM"}
  base_feat = build_draft_feature_matrix(
      pd.DataFrame([base_row]), m_df, champ_df, champ_winrate, include_target=False
  )[feature_cols]
  base_blue_prob = float(draft_model.predict_proba(base_feat)[0, 1])

  used_ids = set(base_draft.values())
  candidate_ids = [
      int(cid)
      for cid in champ_df["champion_id"].dropna().unique()
      if int(cid) not in used_ids
  ]

  id_to_name = {
      int(r["champion_id"]): str(r.get("champion_name", r["champion_id"]))
      for _, r in champ_df.iterrows()
  }
  id_to_role = {
      int(r["champion_id"]): str(r.get("role_primary", ""))
      for _, r in champ_df.iterrows()
  }

  sim_rows = []
  for cid in candidate_ids:
    d = dict(base_draft)
    d[req.swap_slot] = int(cid)
    d["match_fk"] = "DRAFT_SIM"
    sim_rows.append(d)

  candidates_ranking = []
  if sim_rows:
    cand_feat = build_draft_feature_matrix(
        pd.DataFrame(sim_rows),
        m_df,
        champ_df,
        champ_winrate,
        include_target=False,
    )[feature_cols]
    cand_blue_probs = draft_model.predict_proba(cand_feat)[:, 1]

    for cid, p_blue in zip(candidate_ids, cand_blue_probs):
      p_blue_f = float(p_blue)
      p_red_f = 1.0 - p_blue_f
      selected_prob = p_blue_f if req.side == "blue" else p_red_f
      base_selected = (
          base_blue_prob if req.side == "blue" else (1.0 - base_blue_prob)
      )
      en_name = id_to_name.get(int(cid), str(cid))
      candidates_ranking.append({
          "champion_id": int(cid),
          "champion_name": to_korean_champion_name(en_name),
          "champion_name_en": en_name,
          "role_primary": id_to_role.get(int(cid), ""),
          "blueWinRate": round(p_blue_f * 100.0, 2),
          "redWinRate": round(p_red_f * 100.0, 2),
          "selectedWinRate": round(selected_prob * 100.0, 2),
          "gainPp": round((selected_prob - base_selected) * 100.0, 2),
      })

  candidates_ranking.sort(key=lambda x: x["selectedWinRate"], reverse=True)
  base_selected_prob = (
      base_blue_prob if req.side == "blue" else (1.0 - base_blue_prob)
  )

  return {
      "ok": True,
      "side": req.side,
      "swap_slot": req.swap_slot,
      "blueWinRate": round(base_blue_prob * 100.0, 2),
      "redWinRate": round((1.0 - base_blue_prob) * 100.0, 2),
      "selectedWinRate": round(base_selected_prob * 100.0, 2),
      "candidates": candidates_ranking[: max(1, min(req.top_n, 30))],
  }
