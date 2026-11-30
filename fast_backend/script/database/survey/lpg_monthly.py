import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import LPG_MONTHLY_2026_FILE  # noqa: E402
from survey_csv import load_normalized_table  # noqa: E402

if __name__ == "__main__":
    load_normalized_table(
        LPG_MONTHLY_2026_FILE,
        "lpg_monthly_2026",
        int_cols=("year",),
        float_cols=(
            "jan_kg", "feb_kg", "mar_kg", "apr_kg", "may_kg",
            "jun_kg", "jul_kg", "aug_kg", "sep_kg", "oct_kg",
            "jan_oct_total_kg", "jan_oct_co2e_t",
        ),
    )
