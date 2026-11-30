# ====================================================================
# app/api/service/import_svc/excel_import.py
# Survey Excel import (API upload) and row validation shared with the loader scripts
# ====================================================================
from datetime import datetime
import io

import pandas as pd
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.service.submission_svc.fields import FIELD_KEYS
from app.api.service.submission_svc.media_store import save_uploaded_entry
from app.database.crud.village.async_crud import Village_crud, Village_record_crud
from app.database.models import (
    CensusVillage, DEFAULT_YEAR, DataSubmission, Demographics, EnergyConsumption, LandUse, LivestockPopulation,
    TransportActivity, WasteManagement, WaterResources,
)
from app.database.models.user import STATUS_APPROVED

REQUIRED_COLUMNS = ['village_code', 'village_name', 'block_name', 'total_residents', 'total_area_ha']


def _clean_float(val, default: float = 0.0) -> float:
    return default if val is None or pd.isna(val) else float(val)


def _clean_int(val, default: int = 0) -> int:
    return default if val is None or pd.isna(val) else int(float(val))


def _clean_str(val, default: str = "") -> str:
    if val is None or pd.isna(val):
        return default
    text = str(val).strip()
    return text or default


def parse_village_row(row, year: int = DEFAULT_YEAR) -> tuple[dict, dict, str | None]:
    """Validates one Excel row; returns (village core, {model: record}, warning)."""
    vcode = _clean_str(row['village_code'])
    vname = _clean_str(row['village_name'])
    row_year = _clean_int(row.get('year'), year)
    village = {
        'village_code': vcode,
        'village_name': vname,
        'block_name': _clean_str(row['block_name']),
        'subdistrict': _clean_str(row.get('subdistrict'), 'Varanasi'),
        'district': _clean_str(row.get('district'), 'Varanasi'),
        'state': _clean_str(row.get('state'), 'Uttar Pradesh'),
        'data_status': _clean_str(row.get('data_status'), 'BASELINE_SURVEY_DATA'),
        'latitude': _clean_float(row.get('latitude'), 25.3),
        'longitude': _clean_float(row.get('longitude'), 82.9),
    }

    # Validation checks
    pop = max(0, _clean_int(row.get('total_residents'), 0))
    hh = max(0, _clean_int(row.get('total_households'), round(pop / 6.0) if pop > 0 else 0))
    tot_area = max(0.0, _clean_float(row.get('total_area_ha'), 0.0))
    builtup = max(0.0, _clean_float(row.get('builtup_area_ha'), 0.0))
    agri = max(0.0, _clean_float(row.get('agri_area_ha'), 0.0))
    warning = None
    if builtup + agri > tot_area * 1.05 and tot_area > 0:
        warning = f"Village {vname} ({vcode}): Built-up + Agri ({builtup + agri:.1f} ha) exceeds total area ({tot_area:.1f} ha)."

    def amount(col, default=0.0):
        return max(0.0, _clean_float(row.get(col), default))

    def count(col, default=0):
        return max(0, _clean_int(row.get(col), default))

    forest = amount('forest_area_ha')
    pond, river, canal = amount('pond_area_ha'), amount('river_area_ha'), amount('canal_area_ha')
    cows, buffalo, goats, sheep = count('cows_count'), count('buffalo_count'), count('goats_count'), count('sheep_count')
    records = {
        Demographics: {
            'year': row_year, 'total_residents': pop, 'total_households': hh,
            'total_male': count('total_male'), 'total_female': count('total_female'),
        },
        LandUse: {
            'total_area_ha': tot_area, 'builtup_area_ha': builtup, 'agri_area_ha': agri, 'forest_area_ha': forest,
            'barren_area_ha': amount('barren_area_ha'), 'culturable_waste_ha': amount('culturable_waste_ha'),
            'fallow_land_ha': amount('fallow_land_ha'),
            'remaining_area_ha': amount('remaining_area_ha', max(0.0, tot_area - (builtup + agri + forest))),
        },
        WaterResources: {
            'pond_area_ha': pond, 'river_area_ha': river, 'canal_area_ha': canal,
            'well_irrig_area_ha': amount('well_irrig_area_ha'), 'other_water_ha': amount('other_water_ha'),
            'total_water_area_ha': amount('total_water_area_ha', pond + river + canal),
        },
        EnergyConsumption: {
            'year': row_year,
            'lpg_monthly_kg': amount('lpg_monthly_kg'),
            'lpg_months_covered': 10 if row_year == 2026 else 12,
            'lpg_is_partial_year': row_year == 2026,
            'firewood_monthly_kg': amount('firewood_monthly_kg'),
            'electricity_monthly_kwh': amount('electricity_monthly_kwh'),
        },
        WasteManagement: {'year': row_year, 'waste_monthly_kg': amount('waste_monthly_kg')},
        TransportActivity: {
            'year': row_year, 'motorbikes_count': count('motorbikes_count'),
            'petrol_monthly_litres': amount('petrol_monthly_litres'),
        },
        LivestockPopulation: {
            'year': row_year, 'cows_count': cows, 'buffalo_count': buffalo, 'goats_count': goats, 'sheep_count': sheep,
            'total_livestock': count('total_livestock', cows + buffalo + goats + sheep),
        },
    }
    return village, records, warning


async def import_village_excel(
    db: AsyncSession,
    excel: str | bytes,
    year: int = DEFAULT_YEAR,
    admin_user_id: int | None = None,
    admin_username: str | None = None,
    persist_to_media: bool = True,
):
    """
    Imports Excel survey data (file path or file bytes) into the normalized village tables.
    Performs data integrity and range validation, and persists admin imports to media.
    """
    source = io.BytesIO(excel) if isinstance(excel, bytes) else excel
    df = await run_in_threadpool(pd.read_excel, source)
    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing mandatory columns in Excel: {missing}")

    census_codes = set((await db.execute(select(CensusVillage.village_code))).scalars())
    report = {'total_rows': len(df), 'inserted': 0, 'updated': 0, 'warnings': []}
    village_crud = Village_crud(db)
    record_rows = {}
    persisted_entries = []
    for _, row in df.iterrows():
        village, records, warning = parse_village_row(row, year=year)
        if warning:
            report['warnings'].append(warning)
        village_id, inserted = await village_crud.upsert_village(village)
        report['inserted' if inserted else 'updated'] += 1
        merged_values = {}
        for model, record in records.items():
            record_rows.setdefault(model, []).append({'village_id': village_id, **record})
            merged_values.update({k: v for k, v in record.items() if k in FIELD_KEYS and v is not None})
        persisted_entries.append((village, merged_values, int(records[Demographics]['year'])))

    for model, rows in record_rows.items():
        await Village_record_crud(db, model).upsert(rows)

    if persist_to_media:
        now_dt = datetime.now()
        for village, merged_values, row_year in persisted_entries:
            code = village['village_code']
            if code in census_codes:
                db.add(DataSubmission(
                    village_code=code,
                    submitted_by=admin_user_id,
                    source="excel",
                    values=merged_values,
                    status=STATUS_APPROVED,
                    review_comment="Bulk Excel import by admin",
                    reviewed_by=admin_user_id,
                    reviewed_at=now_dt,
                ))
            await save_uploaded_entry(
                village=village,
                values=merged_values,
                full_values=merged_values,
                year=row_year,
                source="excel",
                submitted_by=admin_username,
                reviewed_by=admin_username,
                reviewed_at=now_dt.isoformat(),
                review_comment="Bulk Excel import by admin",
            )
    return report
