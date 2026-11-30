import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import DEMOGRAPHICS_FILE  # noqa: E402
from survey_csv import load_normalized_table  # noqa: E402

if __name__ == "__main__":
    load_normalized_table(
        DEMOGRAPHICS_FILE,
        "demographics",
        int_cols=("year", "total_residents", "total_households", "total_male", "total_female"),
        bool_cols=("is_estimate",),
    )
