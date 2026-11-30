import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import WASTE_FILE  # noqa: E402
from survey_csv import load_normalized_table  # noqa: E402

if __name__ == "__main__":
    load_normalized_table(
        WASTE_FILE,
        "waste_management",
        int_cols=("year",),
        float_cols=("waste_monthly_kg", "waste_rate_kg_person_day"),
        bool_cols=("is_estimate",),
    )
