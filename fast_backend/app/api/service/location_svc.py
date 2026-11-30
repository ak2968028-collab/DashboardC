from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.crud.location.async_crud import Location_crud


class location_svc:

    async def get_states(db: AsyncSession, with_data: bool = False):
        return await Location_crud(db).get_states(with_data=with_data)

    async def get_districts(db: AsyncSession, state_code: int, with_data: bool = False):
        return await Location_crud(db).get_districts(state_code, with_data=with_data)

    async def get_subdistricts(db: AsyncSession, district_code: int, with_data: bool = False):
        return await Location_crud(db).get_subdistricts(district_code, with_data=with_data)

    async def get_villages(db: AsyncSession, subdistrict_code: int | None, search: str | None,
                           district_code: int | None = None, with_data: bool = False):
        if subdistrict_code is None and district_code is None and not search:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                                detail="Pass subdistrict_code, district_code or search (village name)")
        return await Location_crud(db).get_villages(subdistrict_code, search, district_code, with_data=with_data)

    async def get_village(db: AsyncSession, village_code: str):
        village = await Location_crud(db).get_village(village_code)
        if not village:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Census village {village_code} not found")
        return village
