from pathlib import Path
import pandas as pd

# CSV 파일이 있는 폴더 경로 (스크립트와 CSV가 같은 폴더에 있으면 ".")
BASE_DIR = Path(".")
OUT_DIR = Path("./sql_inserts")

# 외래키 참조 순서대로 테이블 매핑 정의
TABLE_SPECS = [
    {
        "csv": "ChampionTbl.csv",
        "table": "champion_tbl",
        "sql_file": "01_insert_champion_tbl.sql",
        "batch_size": 500,
        "columns": {
            "champion_id": "ChampionId",
            "champion_name": "ChampionName",
        },
    },
    {
        "csv": "ItemTbl.csv",
        "table": "item_tbl",
        "sql_file": "02_insert_item_tbl.sql",
        "batch_size": 500,
        "columns": {
            "item_id": "ItemID",
            "item_name": "ItemName",
        },
    },
    {
        "csv": "RankTbl.csv",
        "table": "rank_tbl",
        "sql_file": "03_insert_rank_tbl.sql",
        "batch_size": 500,
        "columns": {
            "rank_id": "RankId",
            "rank_name": "RankName",
        },
    },
    {
        "csv": "MatchTbl.csv",
        "table": "match_tbl",
        "sql_file": "04_insert_match_tbl.sql",
        "batch_size": 1000,
        "columns": {
            "match_id": "MatchId",
            "patch": "Patch",
            "queue_type": "QueueType",
            "rank_fk": "RankFk",
            "game_duration": "GameDuration",
        },
    },
    {
        "csv": "TeamMatchTbl.csv",
        "table": "team_match_tbl",
        "sql_file": "05_insert_team_match_tbl.sql",
        "batch_size": 500,
        "columns": {
            "team_id": "TeamID",
            "match_fk": "MatchFk",
            "b1_champ": "B1Champ",
            "b2_champ": "B2Champ",
            "b3_champ": "B3Champ",
            "b4_champ": "B4Champ",
            "b5_champ": "B5Champ",
            "r1_champ": "R1Champ",
            "r2_champ": "R2Champ",
            "r3_champ": "R3Champ",
            "r4_champ": "R4Champ",
            "r5_champ": "R5Champ",
            "blue_baron_kills": "BlueBaronKills",
            "blue_rift_herald_kills": "BlueRiftHeraldKills",
            "blue_dragon_kills": "BlueDragonKills",
            "blue_tower_kills": "BlueTowerKills",
            "blue_kills": "BlueKills",
            "red_baron_kills": "RedBaronKills",
            "red_rift_herald_kills": "RedRiftHeraldKills",
            "red_dragon_kills": "RedDragonKills",
            "red_tower_kills": "RedTowerKills",
            "red_kills": "RedKills",
            "blue_voidgrub_kills": "BlueVoidgrubKills",
            "red_voidgrub_kills": "RedVoidgrubKills",
            "red_win": "RedWin",
            "blue_win": "BlueWin",
        },
    },
    {
        "csv": "SummonerMatchTbl.csv",
        "table": "summoner_match_tbl",
        "sql_file": "06_insert_summoner_match_tbl.sql",
        "batch_size": 1000,
        "columns": {
            "summoner_match_id": "SummonerMatchId",
            "summoner_fk": "SummonerFk",
            "match_fk": "MatchFk",
            "champion_fk": "ChampionFk",
        },
    },
    {
        "csv": "MatchStatsTbl.csv",
        "table": "match_stats_tbl",
        "sql_file": "07_insert_match_stats_tbl.sql",
        "batch_size": 1000,
        "columns": {
            "match_stats_id": "MatchStatsId",
            "summoner_match_fk": "SummonerMatchFk",
            "minions_killed": "MinionsKilled",
            "dmg_dealt": "DmgDealt",
            "dmg_taken": "DmgTaken",
            "turret_dmg_dealt": "TurretDmgDealt",
            "total_gold": "TotalGold",
            "lane": "Lane",
            "win": "Win",
            "item1": "item1",
            "item2": "item2",
            "item3": "item3",
            "item4": "item4",
            "item5": "item5",
            "item6": "item6",
            "kills": "kills",
            "deaths": "deaths",
            "assists": "assists",
            "primary_key_stone": "PrimaryKeyStone",
            "primary_slot1": "PrimarySlot1",
            "primary_slot2": "PrimarySlot2",
            "primary_slot3": "PrimarySlot3",
            "secondary_slot1": "SecondarySlot1",
            "secondary_slot2": "SecondarySlot2",
            "summoner_spell1": "SummonerSpell1",
            "summoner_spell2": "SummonerSpell2",
            "current_mastery_points": "CurrentMasteryPoints",
            "enemy_champion_fk": "EnemyChampionFk",
            "dragon_kills": "DragonKills",
            "baron_kills": "BaronKills",
            "vision_score": "visionScore",
        },
    },
]

STRING_DB_COLS = {"champion_name", "item_name", "rank_name", "match_id", "patch", "queue_type", "lane"}


def escape_sql_str(val: str) -> str:
    escaped = (
        val.replace("\\", "\\\\")
        .replace("'", "\\'")
        .replace('"', '\\"')
        .replace("\n", "\\n")
        .replace("\r", "\\r")
        .replace("\x00", "")
    )
    return f"'{escaped}'"


def format_sql_value(val, db_col: str) -> str:
    if pd.isna(val):
        return "NULL"
    if db_col in STRING_DB_COLS:
        return escape_sql_str(str(val))
    if isinstance(val, bool):
        return "1" if val else "0"
    if isinstance(val, (int, float)):
        if float(val).is_integer():
            return str(int(val))
        return str(val)
    text = str(val).strip()
    if text == "":
        return "NULL"
    try:
        num = float(text)
        if num.is_integer():
            return str(int(num))
        return str(num)
    except ValueError:
        return escape_sql_str(text)


def generate_sql_for_table(spec: dict) -> tuple[int, int]:
    csv_path = BASE_DIR / spec["csv"]
    if not csv_path.exists():
        raise FileNotFoundError(f"CSV 파일을 찾을 수 없습니다: {csv_path}")

    df = pd.read_csv(csv_path, keep_default_na=True)
    db_cols = list(spec["columns"].keys())
    csv_cols = [spec["columns"][c] for c in db_cols]

    missing_cols = [c for c in csv_cols if c not in df.columns]
    if missing_cols:
        raise ValueError(f"{spec['csv']}에 누락된 컬럼이 있습니다: {missing_cols}")

    sub_df = df[csv_cols].copy()
    sub_df.columns = db_cols

    out_path = OUT_DIR / spec["sql_file"]
    batch_size = spec["batch_size"]
    col_clause = ", ".join(f"`{c}`" for c in db_cols)

    total_rows = len(sub_df)
    batch_count = 0

    with out_path.open("w", encoding="utf-8") as f:
        f.write("SET NAMES utf8mb4;\n")
        f.write("SET FOREIGN_KEY_CHECKS = 0;\n\n")

        for start in range(0, total_rows, batch_size):
            chunk = sub_df.iloc[start : start + batch_size]
            if chunk.empty:
                continue
            batch_count += 1
            f.write(f"INSERT INTO `{spec['table']}` ({col_clause}) VALUES\n")

            row_sqls = []
            for row in chunk.itertuples(index=False, name=None):
                formatted_vals = ", ".join(
                    format_sql_value(v, col_name) for v, col_name in zip(row, db_cols)
                )
                row_sqls.append(f"({formatted_vals})")

            f.write(",\n".join(row_sqls))
            f.write(";\n\n")

        f.write("SET FOREIGN_KEY_CHECKS = 1;\n")

    return total_rows, batch_count


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"출력 폴더: {OUT_DIR.resolve()}")
    print("외래키 순서대로 SQL 파일 생성을 시작합니다...\n")

    for spec in TABLE_SPECS:
        rows, batches = generate_sql_for_table(spec)
        print(f"[완료] {spec['csv']} -> {spec['sql_file']} | {rows:,}행 ({batches:,}개 INSERT 묶음)")

    print("\n모든 SQL 파일 생성이 완료되었습니다.")
    print("실행 순서: 01_insert_champion_tbl.sql ~ 07_insert_match_stats_tbl.sql 순서대로 실행하세요.")


if __name__ == "__main__":
    main()