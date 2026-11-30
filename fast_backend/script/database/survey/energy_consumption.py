import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import ENERGY_FILE  # noqa: E402
from survey_csv import load_normalized_table  # noqa: E402

if __name__ == "__main__":
    load_normalized_table(
        ENERGY_FILE,
        "energy_consumption",
        int_cols=("year", "lpg_months_covered"),
        float_cols=(
            "lpg_monthly_kg", "firewood_monthly_kg", "firewood_low_kg", "firewood_high_kg",
            "electricity_monthly_kwh", "electricity_kwh_low", "electricity_kwh_high", "electricity_co2e_cea727_t_yr",
        ),
        bool_cols=("lpg_is_partial_year", "is_estimate"),
    )
