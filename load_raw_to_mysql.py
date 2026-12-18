from __future__ import annotations

from datetime import datetime
import math
import os
from pathlib import Path
from typing import Iterable

import pandas as pd

# =====================================================================
# 1. 경로 및 출력 설정
# =====================================================================
CSV_DIR = Path(os.getenv("LOL_CSV_DIR", r"C:\study\개인\project\csv_file"))
OUTPUT_SQL_PATH = Path(
    os.getenv("LOL_SQL_OUT", r"C:\study\개인\project\lol_full_dump.sql")
)

# 챔피언 정보 CSV 후보 (우선순위 순: champion_tbl_3.csv -> champion_tbl.csv -> ChampionTbl.csv)
CHAMPION_CSV_CANDIDATES = [
    "champion_tbl_3.csv",
    "champion_tbl.csv",
    "ChampionTbl.csv",
]

# 확장 스키마 기준 champion_tbl 컬럼 목록 (create_lol_tables_updated.sql 기준)
CHAMPION_COLUMNS = [
    "champion_id",
    "champion_name",
    "champion_key",
    "champion_title",
    "role_primary",
    "role_secondary",
    "partype",
    "attack_rating",
    "defense_rating",
    "magic_rating",
    "difficulty_rating",
    "hp",
    "hp_per_level",
    "mp",
    "mp_per_level",
    "movespeed",
    "armor",
    "armor_per_level",
    "spellblock",
    "spellblock_per_level",
    "attack_range",
    "hp_regen",
    "hp_regen_per_level",
    "mp_regen",
    "mp_regen_per_level",
    "attack_damage",
    "attack_damage_per_level",
    "attack_speed_base",
    "attack_speed_per_level",
    "patch_version",
]

DDL_SQL = """-- =====================================================================
-- LoL Ranked Dataset Full SQL Dump (MySQL 8.0+ Compatible)
-- =====================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS lol_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE lol_db;

DROP TABLE IF EXISTS match_stats_tbl;
DROP TABLE IF EXISTS summoner_match_tbl;
DROP TABLE IF EXISTS team_match_tbl;
DROP TABLE IF EXISTS match_tbl;
DROP TABLE IF EXISTS rank_tbl;
DROP TABLE IF EXISTS item_tbl;
DROP TABLE IF EXISTS champion_tbl;

-- 1. 마스터 테이블: 챔피언 (스탯·역할 메타데이터 확장)
CREATE TABLE champion_tbl (
    champion_id INT PRIMARY KEY,
    champion_name VARCHAR(64) NOT NULL,
    champion_key VARCHAR(32) NOT NULL DEFAULT '',
    champion_title VARCHAR(100) NOT NULL DEFAULT '',
    role_primary VARCHAR(20) NOT NULL DEFAULT '',
    role_secondary VARCHAR(20) NOT NULL DEFAULT '',
    partype VARCHAR(20) NOT NULL DEFAULT '',
    attack_rating TINYINT NOT NULL DEFAULT 0,
    defense_rating TINYINT NOT NULL DEFAULT 0,
    magic_rating TINYINT NOT NULL DEFAULT 0,
    difficulty_rating TINYINT NOT NULL DEFAULT 0,
    hp DOUBLE NOT NULL DEFAULT 0,
    hp_per_level DOUBLE NOT NULL DEFAULT 0,
    mp DOUBLE NOT NULL DEFAULT 0,
    mp_per_level DOUBLE NOT NULL DEFAULT 0,
    movespeed DOUBLE NOT NULL DEFAULT 0,
    armor DOUBLE NOT NULL DEFAULT 0,
    armor_per_level DOUBLE NOT NULL DEFAULT 0,
    spellblock DOUBLE NOT NULL DEFAULT 0,
    spellblock_per_level DOUBLE NOT NULL DEFAULT 0,
    attack_range DOUBLE NOT NULL DEFAULT 0,
    hp_regen DOUBLE NOT NULL DEFAULT 0,
    hp_regen_per_level DOUBLE NOT NULL DEFAULT 0,
    mp_regen DOUBLE NOT NULL DEFAULT 0,
    mp_regen_per_level DOUBLE NOT NULL DEFAULT 0,
    attack_damage DOUBLE NOT NULL DEFAULT 0,
    attack_damage_per_level DOUBLE NOT NULL DEFAULT 0,
    attack_speed_base DOUBLE NOT NULL DEFAULT 0,
    attack_speed_per_level DOUBLE NOT NULL DEFAULT 0,
    patch_version VARCHAR(20) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. 마스터 테이블: 아이템
CREATE TABLE item_tbl (
    item_id INT PRIMARY KEY,
    item_name VARCHAR(150) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. 마스터 테이블: 랭크 티어
CREATE TABLE rank_tbl (
    rank_id INT PRIMARY KEY,
    rank_name VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. 경기 기본 테이블
CREATE TABLE match_tbl (
    match_id VARCHAR(20) PRIMARY KEY,
    patch VARCHAR(20) NOT NULL,
    queue_type VARCHAR(20) NOT NULL,
    rank_fk INT NOT NULL,
    game_duration INT NOT NULL,
    CONSTRAINT fk_match_rank FOREIGN KEY (rank_fk) REFERENCES rank_tbl(rank_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. 양팀 조합/오브젝트/승패 테이블
CREATE TABLE team_match_tbl (
    team_id INT PRIMARY KEY,
    match_fk VARCHAR(20) NOT NULL UNIQUE,
    b1_champ INT NOT NULL,
    b2_champ INT NOT NULL,
    b3_champ INT NOT NULL,
    b4_champ INT NOT NULL,
    b5_champ INT NOT NULL,
    r1_champ INT NOT NULL,
    r2_champ INT NOT NULL,
    r3_champ INT NOT NULL,
    r4_champ INT NOT NULL,
    r5_champ INT NOT NULL,
    blue_baron_kills INT NOT NULL,
    blue_rift_herald_kills INT NOT NULL,
    blue_dragon_kills INT NOT NULL,
    blue_tower_kills INT NOT NULL,
    blue_kills INT NOT NULL,
    red_baron_kills INT NOT NULL,
    red_rift_herald_kills INT NOT NULL,
    red_dragon_kills INT NOT NULL,
    red_tower_kills INT NOT NULL,
    red_kills INT NOT NULL,
    blue_voidgrub_kills INT NOT NULL,
    red_voidgrub_kills INT NOT NULL,
    red_win TINYINT NOT NULL,
    blue_win TINYINT NOT NULL,
    CONSTRAINT fk_team_match FOREIGN KEY (match_fk) REFERENCES match_tbl(match_id),
    CONSTRAINT fk_b1_champ FOREIGN KEY (b1_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_b2_champ FOREIGN KEY (b2_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_b3_champ FOREIGN KEY (b3_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_b4_champ FOREIGN KEY (b4_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_b5_champ FOREIGN KEY (b5_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_r1_champ FOREIGN KEY (r1_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_r2_champ FOREIGN KEY (r2_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_r3_champ FOREIGN KEY (r3_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_r4_champ FOREIGN KEY (r4_champ) REFERENCES champion_tbl(champion_id),
    CONSTRAINT fk_r5_champ FOREIGN KEY (r5_champ) REFERENCES champion_tbl(champion_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. 소환사-경기-챔피언 매핑 테이블
CREATE TABLE summoner_match_tbl (
    summoner_match_id INT PRIMARY KEY,
    summoner_fk INT NOT NULL,
    match_fk VARCHAR(20) NOT NULL,
    champion_fk INT NOT NULL,
    CONSTRAINT fk_sm_match FOREIGN KEY (match_fk) REFERENCES match_tbl(match_id),
    CONSTRAINT fk_sm_champ FOREIGN KEY (champion_fk) REFERENCES champion_tbl(champion_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. 플레이어 경기 상세 통계 테이블
CREATE TABLE match_stats_tbl (
    match_stats_id INT PRIMARY KEY,
    summoner_match_fk INT NOT NULL UNIQUE,
    minions_killed INT NOT NULL,
    dmg_dealt INT NOT NULL,
    dmg_taken INT NOT NULL,
    turret_dmg_dealt INT NOT NULL,
    total_gold INT NOT NULL,
    lane VARCHAR(16) NOT NULL,
    win TINYINT NOT NULL,
    item1 INT NOT NULL,
    item2 INT NOT NULL,
    item3 INT NOT NULL,
    item4 INT NOT NULL,
    item5 INT NOT NULL,
    item6 INT NOT NULL,
    kills INT NOT NULL,
    deaths INT NOT NULL,
    assists INT NOT NULL,
    primary_key_stone INT NOT NULL,
    primary_slot1 INT NOT NULL,
    primary_slot2 INT NOT NULL,
    primary_slot3 INT NOT NULL,
    secondary_slot1 INT NOT NULL,
    secondary_slot2 INT NOT NULL,
    summoner_spell1 INT NOT NULL,
    summoner_spell2 INT NOT NULL,
    current_mastery_points BIGINT NOT NULL,
    enemy_champion_fk INT NOT NULL,
    dragon_kills INT NOT NULL,
    baron_kills INT NOT NULL,
    vision_score INT NOT NULL,
    CONSTRAINT fk_stats_sm FOREIGN KEY (summoner_match_fk) REFERENCES summoner_match_tbl(summoner_match_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_team_match_fk ON team_match_tbl(match_fk);
CREATE INDEX idx_sm_match_fk ON summoner_match_tbl(match_fk);
CREATE INDEX idx_sm_summoner_fk ON summoner_match_tbl(summoner_fk);
CREATE INDEX idx_stats_lane ON match_stats_tbl(lane);

SET FOREIGN_KEY_CHECKS = 1;
"""


# =====================================================================
# 2. 헬퍼 함수
# =====================================================================
def to_snake_case(name: str) -> str:
  """PascalCase / camelCase 컬럼명을 snake_case로 변환"""
  chars = []
  for i, ch in enumerate(name):
    if ch.isupper() and i > 0 and not name[i - 1].isupper():
      chars.append("_")
    chars.append(ch.lower())
  return "".join(chars)


def load_csv(csv_dir: Path, filename: str) -> pd.DataFrame:
  path = csv_dir / filename
  if not path.exists():
    raise FileNotFoundError(f"CSV 파일을 찾을 수 없습니다: {path}")
  df = pd.read_csv(path, low_memory=False)
  df.columns = [to_snake_case(col.strip()) for col in df.columns]
  return df


def resolve_champion_csv(csv_dir: Path) -> Path:
  for fname in CHAMPION_CSV_CANDIDATES:
    p = csv_dir / fname
    if p.exists():
      return p
  raise FileNotFoundError(
      f"챔피언 CSV 파일을 찾을 수 없습니다. 확인한 파일: {CHAMPION_CSV_CANDIDATES}"
  )


def sql_literal(val) -> str:
  """파이썬 값을 MySQL SQL 리터럴 문자열로 변환"""
  if val is None or pd.isna(val):
    return "NULL"
  if isinstance(val, (bool,)):
    return "1" if val else "0"
  if isinstance(val, int):
    return str(val)
  if isinstance(val, float):
    if math.isnan(val) or math.isinf(val):
      return "NULL"
    if val.is_integer():
      return str(int(val))
    return repr(val)
  s = str(val)
  s = (
      s.replace("\\", "\\\\")
      .replace("'", "\\'")
      .replace("\r", "\\r")
      .replace("\n", "\\n")
      .replace("\x00", "")
  )
  return f"'{s}'"


def write_insert_batches(
    fh,
    table_name: str,
    df: pd.DataFrame,
    columns: Iterable[str] | None = None,
    batch_size: int = 1000,
) -> int:
  """DataFrame을 multi-row INSERT 구문으로 SQL 파일에 기록"""
  if df.empty:
    fh.write(f"-- [건너뜀] {table_name}: 적재할 행이 없습니다.\n\n")
    print(f"[건너뜀] {table_name}: 적재할 행이 없습니다.")
    return 0

  cols = list(columns) if columns is not None else list(df.columns)
  col_clause = ", ".join(f"`{c}`" for c in cols)
  total_rows = len(df)

  fh.write(f"-- {table_name} ({total_rows:,} rows)\n")
  for start in range(0, total_rows, batch_size):
    chunk = df.iloc[start : start + batch_size]
    row_sqls = []
    for row in chunk[cols].itertuples(index=False, name=None):
      vals_sql = ", ".join(sql_literal(v) for v in row)
      row_sqls.append(f"({vals_sql})")
    fh.write(f"INSERT INTO `{table_name}` ({col_clause}) VALUES\n")
    fh.write(",\n".join(row_sqls))
    fh.write(";\n")
  fh.write("\n")
  print(f"[SQL 작성 완료] {table_name}: {total_rows:,}행")
  return total_rows


# =====================================================================
# 3. 데이터 정제 및 FK 정합성 보장
# =====================================================================
def prepare_tables(csv_dir: Path) -> dict[str, pd.DataFrame]:
  # 1) champion_tbl (champion_tbl_3.csv 등 확장 챔피언 CSV 반영)
  champ_path = resolve_champion_csv(csv_dir)
  print(f"[챔피언 CSV 사용] {champ_path.name}")
  champ_raw = pd.read_csv(champ_path, low_memory=False)
  champ_raw.columns = [to_snake_case(col.strip()) for col in champ_raw.columns]

  # 혹시 컬럼명이 영문/한글로 엇갈린 경우 대비 (예: champion_key <-> champion_name)
  if (
      "champion_name" in champ_raw.columns
      and "champion_key" not in champ_raw.columns
  ):
    champ_raw["champion_key"] = champ_raw["champion_name"]

  champ_df = champ_raw.drop_duplicates(subset=["champion_id"]).copy()
  champ_df["champion_id"] = pd.to_numeric(
      champ_df["champion_id"], errors="coerce"
  )
  champ_df = champ_df.dropna(subset=["champion_id"]).copy()
  champ_df["champion_id"] = champ_df["champion_id"].astype(int)

  int_cols = [
      "attack_rating",
      "defense_rating",
      "magic_rating",
      "difficulty_rating",
  ]
  float_cols = [
      "hp",
      "hp_per_level",
      "mp",
      "mp_per_level",
      "movespeed",
      "armor",
      "armor_per_level",
      "spellblock",
      "spellblock_per_level",
      "attack_range",
      "hp_regen",
      "hp_regen_per_level",
      "mp_regen",
      "mp_regen_per_level",
      "attack_damage",
      "attack_damage_per_level",
      "attack_speed_base",
      "attack_speed_per_level",
  ]
  str_defaults = {
      "champion_name": "",
      "champion_key": "",
      "champion_title": "",
      "role_primary": "",
      "role_secondary": "",
      "partype": "",
      "patch_version": "",
  }

  for col in CHAMPION_COLUMNS:
    if col not in champ_df.columns:
      if col in int_cols or col in float_cols:
        champ_df[col] = 0
      else:
        champ_df[col] = ""

  for col, default_val in str_defaults.items():
    champ_df[col] = champ_df[col].fillna(default_val).astype(str).str.strip()

  for col in int_cols:
    champ_df[col] = (
        pd.to_numeric(champ_df[col], errors="coerce").fillna(0).astype(int)
    )

  for col in float_cols:
    champ_df[col] = (
        pd.to_numeric(champ_df[col], errors="coerce").fillna(0.0).astype(float)
    )

  champ_df = champ_df[CHAMPION_COLUMNS].copy()

  # 2) item_tbl (누락되기 쉬운 0, 3097 아이템 코드 보완)
  item_df = (
      load_csv(csv_dir, "ItemTbl.csv")
      .drop_duplicates(subset=["item_id"])
      .copy()
  )
  item_df["item_id"] = pd.to_numeric(item_df["item_id"], errors="coerce")
  item_df = item_df.dropna(subset=["item_id"]).copy()
  item_df["item_id"] = item_df["item_id"].astype(int)
  item_df["item_name"] = (
      item_df["item_name"].fillna("Unknown_Item").astype(str).str.strip()
  )

  extra_items = pd.DataFrame([
      {"item_id": 0, "item_name": "Empty_Slot"},
      {"item_id": 3097, "item_name": "Unlisted_Item_3097"},
  ])
  item_df = (
      pd.concat([item_df, extra_items], ignore_index=True)
      .drop_duplicates(subset=["item_id"], keep="first")
      .copy()
  )

  # 3) rank_tbl
  rank_df = (
      load_csv(csv_dir, "RankTbl.csv")
      .drop_duplicates(subset=["rank_id"])
      .copy()
  )
  rank_df["rank_id"] = pd.to_numeric(rank_df["rank_id"], errors="coerce")
  rank_df = rank_df.dropna(subset=["rank_id"]).copy()
  rank_df["rank_id"] = rank_df["rank_id"].astype(int)
  rank_df["rank_name"] = rank_df["rank_name"].astype(str).str.strip()

  # 4) match_tbl (rank_fk FK 정합성 보장)
  match_df = (
      load_csv(csv_dir, "MatchTbl.csv")
      .drop_duplicates(subset=["match_id"])
      .copy()
  )
  valid_rank_ids = set(rank_df["rank_id"].astype(int))
  match_df = match_df[match_df["rank_fk"].isin(valid_rank_ids)].copy()

  # 5) team_match_tbl (match_fk, b1~b5/r1~r5 champion FK 정합성 보장)
  team_df = (
      load_csv(csv_dir, "TeamMatchTbl.csv")
      .drop_duplicates(subset=["match_fk"])
      .copy()
  )
  valid_match_ids = set(match_df["match_id"].dropna())
  valid_champ_ids = set(champ_df["champion_id"].astype(int))
  champ_cols = [
      "b1_champ",
      "b2_champ",
      "b3_champ",
      "b4_champ",
      "b5_champ",
      "r1_champ",
      "r2_champ",
      "r3_champ",
      "r4_champ",
      "r5_champ",
  ]
  team_df = team_df[team_df["match_fk"].isin(valid_match_ids)].copy()
  for col in champ_cols:
    if col in team_df.columns:
      team_df = team_df[team_df[col].isin(valid_champ_ids)].copy()
  team_df = team_df.drop_duplicates(subset=["team_id"]).copy()

  # 6) summoner_match_tbl (match_fk, champion_fk FK 정합성 보장)
  sm_df = (
      load_csv(csv_dir, "SummonerMatchTbl.csv")
      .drop_duplicates(subset=["summoner_match_id"])
      .copy()
  )
  sm_df = sm_df[
      sm_df["match_fk"].isin(valid_match_ids)
      & sm_df["champion_fk"].isin(valid_champ_ids)
  ].copy()

  # 7) match_stats_tbl (summoner_match_fk FK 정합성 보장)
  stats_df = (
      load_csv(csv_dir, "MatchStatsTbl.csv")
      .drop_duplicates(subset=["summoner_match_fk"])
      .copy()
  )
  valid_sm_ids = set(sm_df["summoner_match_id"].dropna().astype(int))
  stats_df = stats_df[stats_df["summoner_match_fk"].isin(valid_sm_ids)].copy()
  stats_df = stats_df.drop_duplicates(subset=["match_stats_id"]).copy()

  return {
      "champion_tbl": champ_df,
      "item_tbl": item_df,
      "rank_tbl": rank_df,
      "match_tbl": match_df,
      "team_match_tbl": team_df,
      "summoner_match_tbl": sm_df,
      "match_stats_tbl": stats_df,
  }


def main() -> None:
  tables = prepare_tables(CSV_DIR)
  OUTPUT_SQL_PATH.parent.mkdir(parents=True, exist_ok=True)

  ordered_table_names = [
      "champion_tbl",
      "item_tbl",
      "rank_tbl",
      "match_tbl",
      "team_match_tbl",
      "summoner_match_tbl",
      "match_stats_tbl",
  ]

  with open(OUTPUT_SQL_PATH, "w", encoding="utf-8", newline="\n") as fh:
    fh.write(f"-- Generated at: {datetime.now().isoformat(timespec='seconds')}\n")
    fh.write(f"-- Source dir:   {CSV_DIR}\n\n")
    fh.write(DDL_SQL)
    fh.write("\n-- =====================================================================\n")
    fh.write("-- DATA INSERTS\n")
    fh.write("-- =====================================================================\n\n")

    for tbl_name in ordered_table_names:
      write_insert_batches(fh, tbl_name, tables[tbl_name], batch_size=1000)

  print(f"\n[전체 완료] SQL 파일 생성됨: {OUTPUT_SQL_PATH}")


if __name__ == "__main__":
  main()