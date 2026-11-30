# Village master table, static land/water tables (1:1), and normalized yearly parameter tables (1:many on village_id, year).
from typing import Optional

from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.models.base import Base

DEFAULT_YEAR = 2025


def _opt_float():
    return mapped_column(Float, nullable=True)


def _opt_int():
    return mapped_column(Integer, nullable=True)


class Village(Base):
    """Village identity, administrative location, coordinates, and survey status."""
    __tablename__ = "villages"

    village_code: Mapped[str] = mapped_column(String, unique=True, nullable=False, index=True)
    village_name: Mapped[str] = mapped_column(String, nullable=False, index=True)
    block_name: Mapped[str] = mapped_column(String, nullable=False, index=True)
    subdistrict: Mapped[Optional[str]] = mapped_column(String)
    district: Mapped[str] = mapped_column(String, nullable=False, server_default="Varanasi")
    state: Mapped[str] = mapped_column(String, nullable=False, server_default="Uttar Pradesh")
    latitude: Mapped[Optional[float]] = mapped_column(Float)
    longitude: Mapped[Optional[float]] = mapped_column(Float)
    data_status: Mapped[str] = mapped_column(String, nullable=False, server_default="ORIGINAL_DASHBOARD_DATA")

    land_use: Mapped["LandUse"] = relationship(back_populates="village", cascade="all, delete-orphan")
    water_resources: Mapped["WaterResources"] = relationship(back_populates="village", cascade="all, delete-orphan")

    demographics: Mapped[list["Demographics"]] = relationship(back_populates="village", cascade="all, delete-orphan")
    energy: Mapped[list["EnergyConsumption"]] = relationship(back_populates="village", cascade="all, delete-orphan")
    lpg_monthly_2026: Mapped[list["LpgMonthlySeries"]] = relationship(back_populates="village", cascade="all, delete-orphan")
    waste: Mapped[list["WasteManagement"]] = relationship(back_populates="village", cascade="all, delete-orphan")
    transport: Mapped[list["TransportActivity"]] = relationship(back_populates="village", cascade="all, delete-orphan")
    livestock: Mapped[list["LivestockPopulation"]] = relationship(back_populates="village", cascade="all, delete-orphan")
    emissions: Mapped[list["VillageEmissions"]] = relationship(back_populates="village", cascade="all, delete-orphan")


class VillageRecord:
    """One static row per village, linked 1:1 by village_id."""
    village_id: Mapped[int] = mapped_column(ForeignKey("villages.id", ondelete="CASCADE"), unique=True, nullable=False)


class YearVillageRecord:
    """One row per (village_id, year) for normalized multi-year activity & emission tables."""
    village_id: Mapped[int] = mapped_column(ForeignKey("villages.id", ondelete="CASCADE"), nullable=False, index=True)
    year: Mapped[int] = mapped_column(Integer, nullable=False, index=True, server_default=text(str(DEFAULT_YEAR)))


class LandUse(VillageRecord, Base):
    """Village area split by land-use category (Census 2011 Village Directory & DCHB Part B)."""
    __tablename__ = "land_use"

    total_area_ha: Mapped[Optional[float]] = _opt_float()
    builtup_area_ha: Mapped[Optional[float]] = _opt_float()
    agri_area_ha: Mapped[Optional[float]] = _opt_float()
    forest_area_ha: Mapped[Optional[float]] = _opt_float()
    barren_area_ha: Mapped[Optional[float]] = _opt_float()
    culturable_waste_ha: Mapped[Optional[float]] = _opt_float()
    fallow_land_ha: Mapped[Optional[float]] = _opt_float()
    remaining_area_ha: Mapped[Optional[float]] = _opt_float()
    is_town: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    flag_area_mismatch: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    data_level: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    source_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    village: Mapped["Village"] = relationship(back_populates="land_use")


class WaterResources(VillageRecord, Base):
    """Village surface water (JRC 2024 / WBC-1) and irrigation (Census 2011 / MI-6)."""
    __tablename__ = "water_resources"

    pond_area_ha: Mapped[Optional[float]] = _opt_float()
    river_area_ha: Mapped[Optional[float]] = _opt_float()
    canal_area_ha: Mapped[Optional[float]] = _opt_float()
    stream_drain_area_ha: Mapped[Optional[float]] = _opt_float()
    osm_len_km_canal: Mapped[Optional[float]] = _opt_float()
    wbc_water_bodies_count: Mapped[Optional[int]] = _opt_int()
    well_irrig_area_ha: Mapped[Optional[float]] = _opt_float()
    tank_irrig_area_ha: Mapped[Optional[float]] = _opt_float()
    other_irrig_area_ha: Mapped[Optional[float]] = _opt_float()
    total_irrig_area_ha: Mapped[Optional[float]] = _opt_float()
    mi6_net_irrig_area_ha: Mapped[Optional[float]] = _opt_float()
    other_water_ha: Mapped[Optional[float]] = _opt_float()
    total_water_area_ha: Mapped[Optional[float]] = _opt_float()
    water_confidence: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    pond_area_source: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    flag_water_gt_census: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    flag_likely_cause: Mapped[Optional[str]] = mapped_column(String, nullable=True)

    village: Mapped["Village"] = relationship(back_populates="water_resources")


class Demographics(YearVillageRecord, Base):
    """Population and household counts/projections per village and year."""
    __tablename__ = "demographics"
    __table_args__ = (UniqueConstraint("village_id", "year"),)

    total_residents: Mapped[Optional[int]] = _opt_int()
    total_households: Mapped[Optional[int]] = _opt_int()
    total_male: Mapped[Optional[int]] = _opt_int()
    total_female: Mapped[Optional[int]] = _opt_int()
    is_estimate: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    data_level: Mapped[Optional[str]] = mapped_column(String, nullable=True)

    village: Mapped["Village"] = relationship(back_populates="demographics")


class EnergyConsumption(YearVillageRecord, Base):
    """Monthly LPG, firewood (central/low/high), and electricity (central/low/high) per village and year."""
    __tablename__ = "energy_consumption"
    __table_args__ = (UniqueConstraint("village_id", "year"),)

    lpg_monthly_kg: Mapped[Optional[float]] = _opt_float()
    lpg_months_covered: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("12"))
    lpg_is_partial_year: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    firewood_monthly_kg: Mapped[Optional[float]] = _opt_float()
    firewood_low_kg: Mapped[Optional[float]] = _opt_float()
    firewood_high_kg: Mapped[Optional[float]] = _opt_float()
    electricity_monthly_kwh: Mapped[Optional[float]] = _opt_float()
    electricity_kwh_low: Mapped[Optional[float]] = _opt_float()
    electricity_kwh_high: Mapped[Optional[float]] = _opt_float()
    electricity_co2e_cea727_t_yr: Mapped[Optional[float]] = _opt_float()
    is_estimate: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    data_status: Mapped[Optional[str]] = mapped_column(String, nullable=True)

    village: Mapped["Village"] = relationship(back_populates="energy")


class LpgMonthlySeries(YearVillageRecord, Base):
    """Monthly Jan-Oct 2026 PPAC-scaled LPG series per village."""
    __tablename__ = "lpg_monthly_2026"
    __table_args__ = (UniqueConstraint("village_id", "year"),)

    jan_kg: Mapped[Optional[float]] = _opt_float()
    feb_kg: Mapped[Optional[float]] = _opt_float()
    mar_kg: Mapped[Optional[float]] = _opt_float()
    apr_kg: Mapped[Optional[float]] = _opt_float()
    may_kg: Mapped[Optional[float]] = _opt_float()
    jun_kg: Mapped[Optional[float]] = _opt_float()
    jul_kg: Mapped[Optional[float]] = _opt_float()
    aug_kg: Mapped[Optional[float]] = _opt_float()
    sep_kg: Mapped[Optional[float]] = _opt_float()
    oct_kg: Mapped[Optional[float]] = _opt_float()
    jan_oct_total_kg: Mapped[Optional[float]] = _opt_float()
    jan_oct_co2e_t: Mapped[Optional[float]] = _opt_float()

    village: Mapped["Village"] = relationship(back_populates="lpg_monthly_2026")


class WasteManagement(YearVillageRecord, Base):
    """Modelled monthly household solid waste generation per village and year."""
    __tablename__ = "waste_management"
    __table_args__ = (UniqueConstraint("village_id", "year"),)

    waste_monthly_kg: Mapped[Optional[float]] = _opt_float()
    waste_rate_kg_person_day: Mapped[Optional[float]] = _opt_float()
    is_estimate: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    data_status: Mapped[Optional[str]] = mapped_column(String, nullable=True)

    village: Mapped["Village"] = relationship(back_populates="waste")


class TransportActivity(YearVillageRecord, Base):
    """Modelled petrol two-wheelers and monthly petrol consumption per village and year."""
    __tablename__ = "transport_activity"
    __table_args__ = (UniqueConstraint("village_id", "year"),)

    motorbikes_count: Mapped[Optional[int]] = _opt_int()
    petrol_monthly_litres: Mapped[Optional[float]] = _opt_float()
    is_estimate: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    estimate_status: Mapped[Optional[str]] = mapped_column(String, nullable=True)

    village: Mapped["Village"] = relationship(back_populates="transport")


class LivestockPopulation(YearVillageRecord, Base):
    """Cattle, buffalo, goat, and sheep head counts per village and year (2019 official; 2023-2026 CAGR)."""
    __tablename__ = "livestock_population"
    __table_args__ = (UniqueConstraint("village_id", "year"),)

    cows_count: Mapped[Optional[int]] = _opt_int()
    buffalo_count: Mapped[Optional[int]] = _opt_int()
    goats_count: Mapped[Optional[int]] = _opt_int()
    sheep_count: Mapped[Optional[int]] = _opt_int()
    total_livestock: Mapped[Optional[int]] = _opt_int()
    is_estimate: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    data_level: Mapped[Optional[str]] = mapped_column(String, nullable=True)

    village: Mapped["Village"] = relationship(back_populates="livestock")
