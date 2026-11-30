# Survey attributes a village supervisor can submit, grouped by dashboard section.
# Totals marked derived are recomputed from their parts on approval, not entered.
from app.database.models import (
    DEFAULT_YEAR, Demographics, EnergyConsumption, LandUse, LivestockPopulation, TransportActivity, WasteManagement,
    WaterResources,
)

YEARLY_MODELS = {Demographics, EnergyConsumption, WasteManagement, TransportActivity, LivestockPopulation}

# (key, label, unit, integer?)
SECTIONS = [
    ("Demography", Demographics, [
        ("total_residents", "Total residents", "persons", True),
        ("total_households", "Total households", "households", True),
        ("total_male", "Male population", "persons", True),
        ("total_female", "Female population", "persons", True),
    ]),
    ("Land Use", LandUse, [
        ("total_area_ha", "Total village area", "ha", False),
        ("builtup_area_ha", "Built-up area", "ha", False),
        ("agri_area_ha", "Agricultural area", "ha", False),
        ("forest_area_ha", "Forest area", "ha", False),
        ("barren_area_ha", "Barren / unculturable land", "ha", False),
        ("culturable_waste_ha", "Culturable waste land", "ha", False),
        ("fallow_land_ha", "Fallow land", "ha", False),
    ]),
    ("Water Resources", WaterResources, [
        ("pond_area_ha", "Pond area", "ha", False),
        ("river_area_ha", "River area", "ha", False),
        ("canal_area_ha", "Canal area", "ha", False),
        ("well_irrig_area_ha", "Well-irrigated area", "ha", False),
        ("other_water_ha", "Other water bodies", "ha", False),
    ]),
    ("Energy", EnergyConsumption, [
        ("lpg_monthly_kg", "LPG used", "kg / month", False),
        ("firewood_monthly_kg", "Firewood used", "kg / month", False),
        ("electricity_monthly_kwh", "Electricity used", "kWh / month", False),
    ]),
    ("Waste", WasteManagement, [
        ("waste_monthly_kg", "Solid waste generated", "kg / month", False),
    ]),
    ("Transport", TransportActivity, [
        ("motorbikes_count", "Motorbikes", "count", True),
        ("petrol_monthly_litres", "Petrol used", "litres / month", False),
    ]),
    ("Livestock", LivestockPopulation, [
        ("cows_count", "Cows / cattle", "head", True),
        ("buffalo_count", "Buffaloes", "head", True),
        ("goats_count", "Goats", "head", True),
        ("sheep_count", "Sheep", "head", True),
    ]),
]

FIELDS = [
    {"key": key, "label": label, "unit": unit, "section": section, "integer": integer}
    for section, _, fields in SECTIONS for key, label, unit, integer in fields
]
FIELD_KEYS = [f["key"] for f in FIELDS]
INTEGER_KEYS = {f["key"] for f in FIELDS if f["integer"]}

# Fields required before a village that is not yet on the dashboard can be added.
REQUIRED_FOR_NEW_VILLAGE = ["total_residents", "total_area_ha"]


def with_derived(values: dict) -> dict:
    """Adds dashboard derived totals while preserving explicitly untouched fields cleanly."""
    v = dict(values)
    for k in FIELD_KEYS:
        if k not in v:
            v[k] = None
    num_of = lambda k: v.get(k) or 0
    v["remaining_area_ha"] = max(0.0, num_of("total_area_ha") - (num_of("builtup_area_ha") + num_of("agri_area_ha") + num_of("forest_area_ha")))
    v["total_water_area_ha"] = num_of("pond_area_ha") + num_of("river_area_ha") + num_of("canal_area_ha") + num_of("other_water_ha")
    v["total_livestock"] = num_of("cows_count") + num_of("buffalo_count") + num_of("goats_count") + num_of("sheep_count")
    return v


def record_rows(village_id: int, values: dict, year: int = DEFAULT_YEAR) -> dict:
    """{model: row} for every village parameter table, marking approved Pradhan entries as non-estimated primary data."""
    derived = {LandUse: ["remaining_area_ha"], WaterResources: ["total_water_area_ha"], LivestockPopulation: ["total_livestock"]}
    extra = {
        Demographics: {"is_estimate": False},
        EnergyConsumption: {"lpg_months_covered": 12, "lpg_is_partial_year": False},
        TransportActivity: {"estimate_status": "pradhan_verified"},
    }
    return {
        model: {
            "village_id": village_id,
            **({"year": year} if model in YEARLY_MODELS else {}),
            **{k: values[k] for k, *_ in fields},
            **{k: values[k] for k in derived.get(model, [])},
            **extra.get(model, {}),
        }
        for _, model, fields in SECTIONS
    }
