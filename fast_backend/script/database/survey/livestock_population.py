import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import LIVESTOCK_FILE  # noqa: E402
from survey_csv import load_normalized_table  # noqa: E402

if __name__ == "__main__":
    load_normalized_table(
        LIVESTOCK_FILE,
        "livestock_population",
        int_cols=("year", "cows_count", "buffalo_count", "goats_count", "sheep_count", "total_livestock"),
        bool_cols=("is_estimate",),
    )
