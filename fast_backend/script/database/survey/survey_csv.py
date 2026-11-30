import os
import sys

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import engine, table_has_rows  # noqa: E402

BOOL_MAP = {"true": True, "false": False, "1": True, "0": False, "yes": True, "no": False}


def _read_csv(path: str) -> pd.DataFrame:
    df = pd.read_csv(path, dtype=str, skipinitialspace=True, keep_default_na=False)
    df.columns = df.columns.str.strip()
    df = df.apply(lambda col: col.str.strip())
    return df.replace("", None)


def read_villages_csv(village_file: str) -> pd.DataFrame:
    df = _read_csv(village_file)
    for col in ("latitude", "longitude"):
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    return df


def load_normalized_table(
    csv_file: str,
    table_name: str,
    int_cols: tuple[str, ...] = (),
    float_cols: tuple[str, ...] = (),
    bool_cols: tuple[str, ...] = (),
):
    """Reads a normalized CSV, maps village_code -> villages.id, and inserts into PostgreSQL if empty."""
    try:
        if table_has_rows(table_name):
            print(f"{table_name} already has data, skipping.")
            return

        df = _read_csv(csv_file)
        if "village_code" not in df.columns:
            raise ValueError(f"{csv_file} must contain village_code")

        village_ids = pd.read_sql("SELECT id AS village_id, village_code FROM villages", engine)
        df = df.merge(village_ids, on="village_code", how="inner", validate="many_to_one").drop(columns=["village_code"])

        for col in int_cols:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors="coerce").astype("Int64")
        for col in float_cols:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors="coerce")
        for col in bool_cols:
            if col in df.columns:
                df[col] = df[col].map(lambda v: BOOL_MAP.get(str(v).lower()) if v is not None else None)

        df.to_sql(table_name, engine, if_exists="append", index=False, chunksize=1000, method="multi")
        print(f"{len(df)} rows from {os.path.basename(csv_file)} inserted into {table_name}.")
    except Exception as e:
        print(f"An error occurred loading {table_name}:", e)
        sys.exit(1)
