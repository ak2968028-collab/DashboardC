from sqlalchemy import and_, func, literal_column, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.crud.base.async_base import CrudBase
from app.database.models import (
    DEFAULT_YEAR, Demographics, EnergyConsumption, LandUse, LivestockPopulation, LpgMonthlySeries,
    TransportActivity, Village, VillageEmissions, WasteManagement, WaterResources,
)

E = VillageEmissions

EMISSION_COLUMNS = [
    E.lpg_co2e_t_yr, E.firewood_co2e_t_yr, E.electricity_co2e_t_yr, E.electricity_cea727_co2e_t_yr,
    E.energy_total_co2e_t_yr, E.transport_co2e_t_yr, E.waste_co2e_t_yr,
    E.cattle_co2e_t_yr, E.buffalo_co2e_t_yr, E.goat_sheep_co2e_t_yr, E.livestock_co2e_t_yr,
    E.total_co2e_t_yr, E.per_capita_co2e_kg_yr,
]

# Flat village record used by the dashboard list, map, ranking, comparison & carbon tables.
LIST_COLUMNS = [
    Village.id.label("village_id"), Village.village_code, Village.village_name, Village.block_name,
    Village.subdistrict, Village.district, Village.state, Village.latitude, Village.longitude,
    Demographics.year,
    Demographics.total_residents, Demographics.total_households,
    LandUse.total_area_ha, LandUse.builtup_area_ha, LandUse.agri_area_ha,
    WaterResources.total_water_area_ha,
    EnergyConsumption.lpg_monthly_kg, EnergyConsumption.lpg_months_covered, EnergyConsumption.lpg_is_partial_year,
    EnergyConsumption.firewood_monthly_kg, EnergyConsumption.firewood_low_kg, EnergyConsumption.firewood_high_kg,
    EnergyConsumption.electricity_monthly_kwh, EnergyConsumption.electricity_kwh_low, EnergyConsumption.electricity_kwh_high,
    WasteManagement.waste_monthly_kg,
    TransportActivity.motorbikes_count, TransportActivity.petrol_monthly_litres, TransportActivity.estimate_status,
    LivestockPopulation.cows_count, LivestockPopulation.buffalo_count,
    LivestockPopulation.goats_count, LivestockPopulation.sheep_count, LivestockPopulation.total_livestock,
    *EMISSION_COLUMNS,
]

# Complete record for one village in a given year.
DETAIL_COLUMNS = LIST_COLUMNS + [
    Village.data_status, Village.created_at, Village.modified_at,
    Demographics.total_male, Demographics.total_female, Demographics.is_estimate.label("demographics_is_estimate"),
    LandUse.forest_area_ha, LandUse.barren_area_ha, LandUse.culturable_waste_ha, LandUse.fallow_land_ha,
    LandUse.remaining_area_ha, LandUse.is_town, LandUse.flag_area_mismatch, LandUse.data_level.label("area_data_level"),
    WaterResources.pond_area_ha, WaterResources.river_area_ha, WaterResources.canal_area_ha,
    WaterResources.stream_drain_area_ha, WaterResources.osm_len_km_canal, WaterResources.wbc_water_bodies_count,
    WaterResources.well_irrig_area_ha, WaterResources.tank_irrig_area_ha, WaterResources.other_irrig_area_ha,
    WaterResources.total_irrig_area_ha, WaterResources.mi6_net_irrig_area_ha, WaterResources.other_water_ha,
    WaterResources.water_confidence, WaterResources.pond_area_source, WaterResources.flag_water_gt_census,
]

# Inputs needed by the carbon model for a single year.
ACTIVITY_COLUMNS = [
    Village.id.label("village_id"),
    Demographics.year,
    Demographics.total_residents,
    EnergyConsumption.lpg_monthly_kg,
    EnergyConsumption.lpg_months_covered,
    EnergyConsumption.firewood_monthly_kg,
    EnergyConsumption.electricity_monthly_kwh,
    WasteManagement.waste_monthly_kg,
    TransportActivity.petrol_monthly_litres,
    LivestockPopulation.cows_count,
    LivestockPopulation.buffalo_count,
    LivestockPopulation.goats_count,
    LivestockPopulation.sheep_count,
]

SECTOR_COLUMNS = {
    "LPG Energy": E.lpg_co2e_t_yr,
    "Firewood Energy": E.firewood_co2e_t_yr,
    "Electricity Energy": E.electricity_co2e_t_yr,
    "Transport (Petrol)": E.transport_co2e_t_yr,
    "Solid Waste": E.waste_co2e_t_yr,
    "Cattle Enteric": E.cattle_co2e_t_yr,
    "Buffalo Enteric": E.buffalo_co2e_t_yr,
    "Goat & Sheep Enteric": E.goat_sheep_co2e_t_yr,
}

STATIC_RECORD_MODELS = [LandUse, WaterResources]
YEARLY_RECORD_MODELS = [Demographics, EnergyConsumption, WasteManagement, TransportActivity, LivestockPopulation]
VILLAGE_RECORD_MODELS = [*STATIC_RECORD_MODELS, *YEARLY_RECORD_MODELS]


def _joined(*columns, year: int = DEFAULT_YEAR):
    query = select(*columns).select_from(Village)
    for model in STATIC_RECORD_MODELS:
        query = query.outerjoin(model, model.village_id == Village.id)
    for model in [*YEARLY_RECORD_MODELS, VillageEmissions]:
        query = query.outerjoin(model, and_(model.village_id == Village.id, model.year == year))
    return query


class Village_crud(CrudBase):

    def __init__(self, db: AsyncSession, Model=Village):
        super().__init__(db, Model)

    async def get_available_years(self) -> list[int]:
        result = await self.db.execute(select(Demographics.year).distinct().order_by(Demographics.year))
        years = list(result.scalars())
        return years or [DEFAULT_YEAR]

    async def get_records(self, block_name: str | None = None, year: int = DEFAULT_YEAR) -> list[dict]:
        query = _joined(*LIST_COLUMNS, year=year)
        if block_name and block_name != "All Blocks":
            query = query.where(Village.block_name == block_name)
        result = await self.db.execute(query.order_by(Village.village_name))
        return [dict(r) for r in result.mappings()]

    async def get_details(self, village_code: str, year: int = DEFAULT_YEAR) -> dict | None:
        query = _joined(*DETAIL_COLUMNS, year=year).where(Village.village_code == village_code)
        row = (await self.db.execute(query)).mappings().first()
        if not row:
            return None
        data = dict(row)
        vid = data["village_id"]
        # Attach multi-year trajectory for Carbon & Sector comparisons
        hist_q = (
            select(
                Demographics.year,
                Demographics.total_residents,
                Demographics.total_households,
                EnergyConsumption.lpg_monthly_kg,
                EnergyConsumption.lpg_months_covered,
                EnergyConsumption.firewood_monthly_kg,
                EnergyConsumption.electricity_monthly_kwh,
                WasteManagement.waste_monthly_kg,
                TransportActivity.motorbikes_count,
                TransportActivity.petrol_monthly_litres,
                LivestockPopulation.cows_count,
                LivestockPopulation.buffalo_count,
                LivestockPopulation.goats_count,
                LivestockPopulation.sheep_count,
                E.lpg_co2e_t_yr,
                E.firewood_co2e_t_yr,
                E.electricity_co2e_t_yr,
                E.electricity_cea727_co2e_t_yr,
                E.energy_total_co2e_t_yr,
                E.transport_co2e_t_yr,
                E.waste_co2e_t_yr,
                E.cattle_co2e_t_yr,
                E.buffalo_co2e_t_yr,
                E.goat_sheep_co2e_t_yr,
                E.livestock_co2e_t_yr,
                E.total_co2e_t_yr,
                E.per_capita_co2e_kg_yr,
            )
            .select_from(Demographics)
            .outerjoin(EnergyConsumption, and_(EnergyConsumption.village_id == vid, EnergyConsumption.year == Demographics.year))
            .outerjoin(WasteManagement, and_(WasteManagement.village_id == vid, WasteManagement.year == Demographics.year))
            .outerjoin(TransportActivity, and_(TransportActivity.village_id == vid, TransportActivity.year == Demographics.year))
            .outerjoin(LivestockPopulation, and_(LivestockPopulation.village_id == vid, LivestockPopulation.year == Demographics.year))
            .outerjoin(E, and_(E.village_id == vid, E.year == Demographics.year))
            .where(Demographics.village_id == vid)
            .order_by(Demographics.year)
        )
        data["yearly_history"] = [dict(r) for r in (await self.db.execute(hist_q)).mappings()]

        lpg26_q = select(LpgMonthlySeries).where(LpgMonthlySeries.village_id == vid, LpgMonthlySeries.year == 2026)
        lpg26 = (await self.db.execute(lpg26_q)).scalar_one_or_none()
        if lpg26:
            data["lpg_monthly_2026"] = {
                "jan": lpg26.jan_kg, "feb": lpg26.feb_kg, "mar": lpg26.mar_kg, "apr": lpg26.apr_kg,
                "may": lpg26.may_kg, "jun": lpg26.jun_kg, "jul": lpg26.jul_kg, "aug": lpg26.aug_kg,
                "sep": lpg26.sep_kg, "oct": lpg26.oct_kg,
                "jan_oct_total_kg": lpg26.jan_oct_total_kg, "jan_oct_co2e_t": lpg26.jan_oct_co2e_t,
            }
        else:
            data["lpg_monthly_2026"] = None
        return data

    async def get_blocks(self) -> list[str]:
        result = await self.db.execute(select(Village.block_name).distinct().order_by(Village.block_name))
        return list(result.scalars())

    async def get_activity_data(self, year: int = DEFAULT_YEAR) -> list[dict]:
        result = await self.db.execute(_joined(*ACTIVITY_COLUMNS, year=year))
        rows = [dict(r) for r in result.mappings()]
        for r in rows:
            r["year"] = year
        return rows

    async def get_district_totals(self, year: int = DEFAULT_YEAR) -> dict:
        query = _joined(
            func.count(Village.id).label("total_villages"),
            func.coalesce(func.sum(Demographics.total_residents), 0).label("total_population"),
            func.coalesce(func.sum(LandUse.total_area_ha), 0).label("total_area_ha"),
            func.coalesce(func.sum(E.total_co2e_t_yr), 0).label("total_co2e_t_yr"),
            func.coalesce(func.avg(E.per_capita_co2e_kg_yr), 0).label("mean_per_capita_co2e_kg_yr"),
            year=year,
        )
        return dict((await self.db.execute(query)).mappings().one())

    async def get_block_emissions(self, year: int = DEFAULT_YEAR) -> list[dict]:
        total = func.coalesce(func.sum(E.total_co2e_t_yr), 0).label("total_co2e_t_yr")
        query = _joined(Village.block_name, total, year=year).group_by(Village.block_name).order_by(total.desc())
        return [dict(r) for r in (await self.db.execute(query)).mappings()]

    async def get_sector_emissions(self, year: int = DEFAULT_YEAR) -> list[dict]:
        query = select(*[func.coalesce(func.sum(col), 0).label(name) for name, col in SECTOR_COLUMNS.items()]).where(E.year == year)
        sums = (await self.db.execute(query)).mappings().one()
        return [{"sector": name, "co2e_t_yr": float(sums[name])} for name in SECTOR_COLUMNS]

    async def upsert_village(self, data: dict) -> tuple[int, bool]:
        """Inserts or updates a village by census code; returns (village id, was inserted)."""
        stmt = insert(Village).values(**data)
        stmt = stmt.on_conflict_do_update(
            index_elements=["village_code"],
            set_={**{c: stmt.excluded[c] for c in data if c != "village_code"}, "modified_at": func.now()},
        ).returning(Village.id, literal_column("(xmax = 0)"))
        village_id, inserted = (await self.db.execute(stmt)).one()
        return village_id, inserted


class Village_record_crud(CrudBase):
    """Upserts rows of one village parameter table (static 1:1 or yearly 1:many)."""

    def __init__(self, db: AsyncSession, Model):
        super().__init__(db, Model)

    async def upsert(self, rows: list[dict]):
        conflict_cols = "village_id" if self.Model in STATIC_RECORD_MODELS else ["village_id", "year"]
        await self.upsert_many(rows, conflict_cols=conflict_cols)
