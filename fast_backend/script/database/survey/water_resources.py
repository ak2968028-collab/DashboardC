import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import WATER_RESOURCES_FILE  # noqa: E402
from survey_csv import load_normalized_table  # noqa: E402

if __name__ == "__main__":
    load_normalized_table(
        WATER_RESOURCES_FILE,
        "water_resources",
        int_cols=("wbc_water_bodies_count",),
        float_cols=(
            "pond_area_ha", "river_area_ha", "canal_area_ha", "stream_drain_area_ha", "osm_len_km_canal",
            "well_irrig_area_ha", "tank_irrig_area_ha", "other_irrig_area_ha", "total_irrig_area_ha",
            "mi6_net_irrig_area_ha", "other_water_ha", "total_water_area_ha",
        ),
        bool_cols=("flag_water_gt_census",),
    )
