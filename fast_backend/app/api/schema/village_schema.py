from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel


class Village_record(BaseModel):
    """Village activity data and calculated emissions (dashboard list / map / ranking)."""
    village_id: int
    village_code: str
    village_name: str
    block_name: str
    subdistrict: Optional[str] = None
    district: str
    state: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    year: Optional[int] = None
    total_residents: Optional[int] = None
    total_households: Optional[int] = None
    total_area_ha: Optional[float] = None
    builtup_area_ha: Optional[float] = None
    agri_area_ha: Optional[float] = None
    total_water_area_ha: Optional[float] = None
    lpg_monthly_kg: Optional[float] = None
    lpg_months_covered: Optional[int] = None
    lpg_is_partial_year: Optional[bool] = None
    firewood_monthly_kg: Optional[float] = None
    firewood_low_kg: Optional[float] = None
    firewood_high_kg: Optional[float] = None
    electricity_monthly_kwh: Optional[float] = None
    electricity_kwh_low: Optional[float] = None
    electricity_kwh_high: Optional[float] = None
    waste_monthly_kg: Optional[float] = None
    motorbikes_count: Optional[int] = None
    petrol_monthly_litres: Optional[float] = None
    estimate_status: Optional[str] = None
    cows_count: Optional[int] = None
    buffalo_count: Optional[int] = None
    goats_count: Optional[int] = None
    sheep_count: Optional[int] = None
    total_livestock: Optional[int] = None
    lpg_co2e_t_yr: Optional[float] = None
    firewood_co2e_t_yr: Optional[float] = None
    electricity_co2e_t_yr: Optional[float] = None
    electricity_cea727_co2e_t_yr: Optional[float] = None
    energy_total_co2e_t_yr: Optional[float] = None
    transport_co2e_t_yr: Optional[float] = None
    waste_co2e_t_yr: Optional[float] = None
    cattle_co2e_t_yr: Optional[float] = None
    buffalo_co2e_t_yr: Optional[float] = None
    goat_sheep_co2e_t_yr: Optional[float] = None
    livestock_co2e_t_yr: Optional[float] = None
    total_co2e_t_yr: Optional[float] = None
    per_capita_co2e_kg_yr: Optional[float] = None


class Village_details(Village_record):
    """Complete multi-table record for one village in a given year plus historical & monthly series."""
    data_status: str
    created_at: datetime
    modified_at: datetime
    total_male: Optional[int] = None
    total_female: Optional[int] = None
    demographics_is_estimate: Optional[bool] = None
    forest_area_ha: Optional[float] = None
    barren_area_ha: Optional[float] = None
    culturable_waste_ha: Optional[float] = None
    fallow_land_ha: Optional[float] = None
    remaining_area_ha: Optional[float] = None
    is_town: Optional[bool] = None
    flag_area_mismatch: Optional[bool] = None
    area_data_level: Optional[str] = None
    pond_area_ha: Optional[float] = None
    river_area_ha: Optional[float] = None
    canal_area_ha: Optional[float] = None
    stream_drain_area_ha: Optional[float] = None
    osm_len_km_canal: Optional[float] = None
    wbc_water_bodies_count: Optional[int] = None
    well_irrig_area_ha: Optional[float] = None
    tank_irrig_area_ha: Optional[float] = None
    other_irrig_area_ha: Optional[float] = None
    total_irrig_area_ha: Optional[float] = None
    mi6_net_irrig_area_ha: Optional[float] = None
    other_water_ha: Optional[float] = None
    water_confidence: Optional[str] = None
    pond_area_source: Optional[str] = None
    flag_water_gt_census: Optional[bool] = None
    yearly_history: list[dict[str, Any]] = []
    lpg_monthly_2026: Optional[dict[str, Any]] = None
