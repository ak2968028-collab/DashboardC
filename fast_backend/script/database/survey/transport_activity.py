import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import TRANSPORT_FILE  # noqa: E402
from survey_csv import load_normalized_table  # noqa: E402

if __name__ == "__main__":
    load_normalized_table(
        TRANSPORT_FILE,
        "transport_activity",
        int_cols=("year", "motorbikes_count"),
        float_cols=("petrol_monthly_litres",),
        bool_cols=("is_estimate",),
    )
