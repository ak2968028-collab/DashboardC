from sqlalchemy import and_, exists, func, select, union
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.crud.base.async_base import CrudBase
from app.database.models import CensusVillage, District, State, Subdistrict, Village

SEARCH_LIMIT = 50

VILLAGE_COLUMNS = [
    CensusVillage.village_code, CensusVillage.village_name, CensusVillage.subdistrict_code,
    CensusVillage.population_2011,
    exists().where(Village.village_code == CensusVillage.village_code).label("on_dashboard"),
]

# Village with its full State > District > Sub-district path.
HIERARCHY_COLUMNS = VILLAGE_COLUMNS + [
    Subdistrict.subdistrict_name, District.district_code, District.district_name, State.state_code, State.state_name,
]


def _state_codes_with_data():
    """State codes represented in `villages` (matched by Census code or state name)."""
    by_code = (
        select(District.state_code)
        .join(Subdistrict, Subdistrict.district_code == District.district_code)
        .join(CensusVillage, CensusVillage.subdistrict_code == Subdistrict.subdistrict_code)
        .join(Village, Village.village_code == CensusVillage.village_code)
    )
    by_name = select(State.state_code).join(
        Village, func.lower(func.trim(Village.state)) == func.lower(State.state_name),
    )
    return union(by_code, by_name)


def _district_codes_with_data():
    """District codes represented in `villages` (matched by Census code or district+state name)."""
    by_code = (
        select(Subdistrict.district_code)
        .join(CensusVillage, CensusVillage.subdistrict_code == Subdistrict.subdistrict_code)
        .join(Village, Village.village_code == CensusVillage.village_code)
    )
    by_name = (
        select(District.district_code)
        .join(State, State.state_code == District.state_code)
        .join(
            Village,
            and_(
                func.lower(func.trim(Village.district)) == func.lower(District.district_name),
                func.lower(func.trim(Village.state)) == func.lower(State.state_name),
            ),
        )
    )
    return union(by_code, by_name)


def _subdistrict_codes_with_data():
    """Sub-district codes represented in `villages` (matched by Census code or subdistrict+district+state name)."""
    by_code = select(CensusVillage.subdistrict_code).join(
        Village, Village.village_code == CensusVillage.village_code,
    )
    by_name = (
        select(Subdistrict.subdistrict_code)
        .join(District, District.district_code == Subdistrict.district_code)
        .join(State, State.state_code == District.state_code)
        .join(
            Village,
            and_(
                func.lower(func.trim(Village.subdistrict)) == func.lower(Subdistrict.subdistrict_name),
                func.lower(func.trim(Village.district)) == func.lower(District.district_name),
                func.lower(func.trim(Village.state)) == func.lower(State.state_name),
            ),
        )
    )
    return union(by_code, by_name)


class Location_crud(CrudBase):

    def __init__(self, db: AsyncSession, Model=CensusVillage):
        super().__init__(db, Model)

    async def _rows(self, query) -> list[dict]:
        return [dict(r) for r in (await self.db.execute(query)).mappings()]

    async def get_states(self, with_data: bool = False) -> list[dict]:
        query = select(State.state_code, State.state_name).order_by(State.state_name)
        if with_data:
            query = query.where(State.state_code.in_(_state_codes_with_data()))
        return await self._rows(query)

    async def get_districts(self, state_code: int, with_data: bool = False) -> list[dict]:
        query = (select(District.district_code, District.district_name, District.state_code)
                 .where(District.state_code == state_code).order_by(District.district_name))
        if with_data:
            query = query.where(District.district_code.in_(_district_codes_with_data()))
        return await self._rows(query)

    async def get_subdistricts(self, district_code: int, with_data: bool = False) -> list[dict]:
        query = (select(Subdistrict.subdistrict_code, Subdistrict.subdistrict_name, Subdistrict.district_code)
                 .where(Subdistrict.district_code == district_code).order_by(Subdistrict.subdistrict_name))
        if with_data:
            query = query.where(Subdistrict.subdistrict_code.in_(_subdistrict_codes_with_data()))
        return await self._rows(query)

    async def get_villages(self, subdistrict_code: int | None = None, search: str | None = None,
                           district_code: int | None = None, with_data: bool = False) -> list[dict]:
        query = select(*VILLAGE_COLUMNS).order_by(CensusVillage.village_name)
        if with_data:
            query = query.where(exists().where(Village.village_code == CensusVillage.village_code))
        if subdistrict_code is not None:
            query = query.where(CensusVillage.subdistrict_code == subdistrict_code)
        if district_code is not None:
            query = query.where(CensusVillage.subdistrict_code.in_(
                select(Subdistrict.subdistrict_code).where(Subdistrict.district_code == district_code)))
        if search:
            query = query.where(CensusVillage.village_name.ilike(f"%{search}%"))
            if subdistrict_code is None and district_code is None:
                query = query.limit(SEARCH_LIMIT)
        return await self._rows(query)

    async def get_village(self, village_code: str) -> dict | None:
        query = (select(*HIERARCHY_COLUMNS)
                 .join(Subdistrict, Subdistrict.subdistrict_code == CensusVillage.subdistrict_code)
                 .join(District, District.district_code == Subdistrict.district_code)
                 .join(State, State.state_code == District.state_code)
                 .where(CensusVillage.village_code == village_code))
        row = (await self.db.execute(query)).mappings().first()
        return dict(row) if row else None
