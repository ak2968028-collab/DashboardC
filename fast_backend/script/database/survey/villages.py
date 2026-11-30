import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import VILLAGE_FILE, engine, table_has_rows  # noqa: E402
from survey_csv import read_villages_csv  # noqa: E402

TABLE_NAME = "villages"


def load_survey_to_db():
    try:
        if table_has_rows(TABLE_NAME):
            print(f"{TABLE_NAME} already has data, skipping.")
            return
        df = read_villages_csv(VILLAGE_FILE)
        df.to_sql(TABLE_NAME, engine, if_exists="append", index=False, chunksize=500, method="multi")
        print(f"{len(df)} villages from {VILLAGE_FILE} inserted into {TABLE_NAME}.")
    except Exception as e:
        print("An error occurred:", e)
        sys.exit(1)


if __name__ == "__main__":
    load_survey_to_db()
