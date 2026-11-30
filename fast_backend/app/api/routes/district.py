from fastapi import APIRouter, Query

from app.api.schema.district_schema import District_summary
from app.api.service.village_svc import village_svc
from app.database.config.dependency import db_read
from app.database.models import DEFAULT_YEAR

router = APIRouter()


@router.get("/years", response_model=list[int])
async def get_years(db: db_read):
    """Available survey/projection years in the dashboard database."""
    return await village_svc.get_years(db)


@router.get("/blocks", response_model=list[str])
async def get_blocks(db: db_read):
    return await village_svc.get_blocks(db)


@router.get("/summary", response_model=District_summary)
async def get_summary(db: db_read, year: int = Query(DEFAULT_YEAR)):
    """District KPIs, block-wise emissions and sectoral breakdown for a given year."""
    return await village_svc.get_summary(db, year=year)
