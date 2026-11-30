import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import LAND_USE_FILE  # noqa: E402
from survey_csv import load_normalized_table  # noqa: E402

if __name__ == "__main__":
    load_normalized_table(
        LAND_USE_FILE,
        "land_use",
        float_cols=(
            "total_area_ha", "builtup_area_ha", "agri_area_ha", "forest_area_ha",
            "barren_area_ha", "culturable_waste_ha", "fallow_land_ha", "remaining_area_ha",
        ),
        bool_cols=("is_town", "flag_area_mismatch"),
    )
