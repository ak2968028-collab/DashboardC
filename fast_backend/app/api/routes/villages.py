from fastapi import APIRouter, Query
from fastapi.responses import Response

from app.api.schema.scene_schema import Village_elevation, Village_scene
from app.api.schema.village_schema import Village_details, Village_record
from app.api.service.auth_svc.dependencies import current_user
from app.api.service.report_svc.reporting import ADVANCED
from app.api.service.scene_svc import scene_svc
from app.api.service.village_svc import village_svc
from app.database.config.dependency import db_read
from app.database.models import DEFAULT_YEAR

router = APIRouter()


@router.get("", response_model=list[Village_record])
async def get_villages(
    db: db_read,
    block: str | None = Query(None, description="Filter by block name"),
    year: int = Query(DEFAULT_YEAR, description="Survey/projection year (2024, 2025, 2026)"),
):
    """All villages with activity data and calculated emissions for a given year."""
    return await village_svc.get_villages(db, block, year=year)


@router.get("/{village_code}", response_model=Village_details)
async def get_village(
    db: db_read,
    village_code: str,
    year: int = Query(DEFAULT_YEAR, description="Survey/projection year (2024, 2025, 2026)"),
):
    """Complete record of all parameters, multi-year history, and emissions for one village."""
    return await village_svc.get_village(db, village_code, year=year)


@router.get("/{village_code}/scene", response_model=Village_scene)
async def get_village_scene(db: db_read, village_code: str):
    """Real cadastral layout of the village (khasra parcels, estimated settlement, house markers) for the
    Carbon Lab 3D view. 404 when the parcel GeoPackage has no parcels for this village."""
    return await scene_svc.get_scene(db, village_code)


@router.get("/{village_code}/elevation", response_model=Village_elevation)
async def get_village_elevation(db: db_read, village_code: str):
    """Digital Elevation Model (DEM) profile, 3D relief grid and house elevations for one village."""
    return await scene_svc.get_elevation(db, village_code)


@router.get("/{village_code}/cadastral")
async def get_village_cadastral(db: db_read, village_code: str):
    """Khasra parcels (with LULC land use) and the village boundary dissolved from them, as WGS84 GeoJSON.
    404 when the parcel GeoPackage has no parcels for this village."""
    return await scene_svc.get_cadastral(db, village_code)


@router.get("/{village_code}/report.pdf")
async def get_village_report(db: db_read, village_code: str):
    """Basic village report (public): purpose, profile, location maps and carbon footprint."""
    pdf, filename = await village_svc.village_pdf(db, village_code)
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/{village_code}/report-advanced.pdf")
async def get_village_advanced_report(db: db_read, _: current_user, village_code: str):
    """Advanced village report for logged-in Pradhans and admins: full inventory, district emission map,
    benchmarking, reduction opportunities, data provenance and methodology annex."""
    pdf, filename = await village_svc.village_pdf(db, village_code, ADVANCED)
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/{village_code}/export.csv")
async def get_village_csv(db: db_read, village_code: str):
    csv, filename = await village_svc.village_csv(db, village_code)
    return Response(csv, media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})
