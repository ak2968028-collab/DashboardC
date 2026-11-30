"""Loads dataset_methodologies.csv (extracted from the 13 domain methodology PDFs) into dataset_methodologies."""
import os
import sys

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import METHODOLOGIES_FILE, engine, table_has_rows  # noqa: E402

TABLE_NAME = "dataset_methodologies"


def load_methodologies():
    try:
        if table_has_rows(TABLE_NAME):
            print(f"{TABLE_NAME} already has data, skipping.")
            return
        df = pd.read_csv(METHODOLOGIES_FILE, dtype=str, keep_default_na=False)
        df.to_sql(TABLE_NAME, engine, if_exists="append", index=False)
        print(f"{len(df)} methodology records inserted into {TABLE_NAME}.")
    except Exception as e:
        print("An error occurred loading dataset_methodologies:", e)
        sys.exit(1)


if __name__ == "__main__":
    load_methodologies()
