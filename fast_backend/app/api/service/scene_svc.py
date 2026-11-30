"""Village layout for the Carbon Lab 3D view, built from the cadastral (khasra) parcels (GeoServer layer
khasra_parcels, published from media by script/geoserver_publish.py).

Land use comes from the LULC raster: every parcel takes the LULC pixels whose centres fall inside it and is
classed by the dominant cover. Houses are placed on the built-up pixels themselves, so hamlets show where they
really are; pasture goes to rangeland (else nearby cropland), the dump to bare ground and trees to tree pixels.
Villages outside the LULC extent fall back to an estimate: the parcels closest to the densest cluster of small
parcels are taken as built-up until they cover the village's surveyed built-up area."""
import json
import re
import threading
import urllib.parse

import geopandas as gpd
import numpy as np
import shapely
from fastapi import HTTPException, status
from fastapi.concurrency import run_in_threadpool
from pyproj import Transformer
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.service.geoserver_svc import emission_rasters, factors
from app.api.service.geoserver_svc.geoserver import DEM_LAYER, WORKSPACE, ows_get
from app.api.service.village_svc import village_svc
from app.conf.settings import settings
from app.database.models import VillageBoundary

PARCEL_LAYER = "khasra_parcels"
GPKG_PATH = settings.MEDIA_DIR / "Smulation data" / "varanasi.gpkg"
SIMPLIFY_M = 1.0
NEIGHBOUR_M = 100.0     # radius for the parcel-density count that locates the settlement core (fallback)
MAX_HOUSES = 150        # house markers drawn; each stands for several households in big villages
PASTURE_HA = 3.0        # grazing ground taken from the land nearest the settlement
N_TREES = 24
LULC_MIN_COVER = 0.5    # share of the village area the LULC must cover before it is used
BUILTUP_SHARE = 0.5     # parcels at least this built-up (by LULC pixels) form the settlement

# LULC legend label -> parcel use drawn by the 3D view
USE_BY_LABEL = {
    "Builtup Area": "builtup", "Cropland": "cropland", "Trees": "trees", "Water": "water",
    "Rangeland": "rangeland", "Bare Ground": "bare", "Flooded vegetation": "water",
}
_TO_UTM = Transformer.from_crs(4326, 32644, always_xy=True)
_TO_LONLAT = Transformer.from_crs(32644, 4326, always_xy=True)
_TO_DEM = Transformer.from_crs(32644, 3395, always_xy=True)

_CACHE_LOCK = threading.Lock()
_DEM_CACHE: tuple | None = None
_LULC_CACHE: tuple | None = None
_SCENE_CACHE: dict[tuple, dict] = {}
_SCENE_CACHE_MAX = 64


def _dem_data():
    """The DEM from GeoServer (WCS); never caches failures so startup races heal automatically."""
    global _DEM_CACHE
    if _DEM_CACHE is not None:
        return _DEM_CACHE
    try:
        tif = ows_get(f"/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId={WORKSPACE}__{DEM_LAYER}"
                      "&format=image/tiff", timeout=120)
        grid, _nodata, (x0, dx, y0, _dy) = factors._read_geotiff(tif)
        data = (grid, x0, y0, abs(dx))
        with _CACHE_LOCK:
            _DEM_CACHE = data
        return data
    except Exception:
        return None


def sample_elevation(ux: float, uy: float) -> float:
    """Samples elevation in metres above sea level for a UTM 44N coordinate with bilinear interpolation."""
    data = _dem_data()
    if not data:
        return 80.0
    grid, x0, y0, px_size = data
    dx, dy = _TO_DEM.transform(ux, uy)
    c_f = (dx - (x0 + px_size / 2)) / px_size
    r_f = ((y0 - px_size / 2) - dy) / px_size
    h, w = grid.shape
    c0 = max(0, min(w - 1, int(np.floor(c_f))))
    r0 = max(0, min(h - 1, int(np.floor(r_f))))
    c1 = max(0, min(w - 1, c0 + 1))
    r1 = max(0, min(h - 1, r0 + 1))
    fc = float(c_f - c0)
    fr = float(r_f - r0)
    v00, v01 = float(grid[r0, c0]), float(grid[r0, c1])
    v10, v11 = float(grid[r1, c0]), float(grid[r1, c1])
    top = v00 * (1.0 - fc) + v01 * fc
    bot = v10 * (1.0 - fc) + v11 * fc
    val = top * (1.0 - fr) + bot * fr
    return 80.0 if val < 0 else val


def _read_parcels_local(village_code: str) -> gpd.GeoDataFrame | None:
    """Direct local fallback to varanasi.gpkg when GeoServer WFS khasra_parcels is unavailable."""
    if not GPKG_PATH.is_file():
        return None
    try:
        df = gpd.read_file(GPKG_PATH, layer="varanasi", where=f"vill_code='{village_code}'")
    except Exception:
        return None
    if df.empty:
        return gpd.GeoDataFrame({"khasra": [], "area_m2": []}, geometry=[], crs=32644)
    if df.crs is None or df.crs.to_epsg() != 32644:
        df = df.to_crs(32644)
    return df[["khasra", "area_m2", "geometry"]]


def _read_parcels(village_code: str):
    """Khasra parcels of one village from GeoServer (WFS) with local varanasi.gpkg fallback, in UTM 44N."""
    if not re.fullmatch(r"\d{1,10}", str(village_code)):  # codes are digits; also keeps the filter safe
        return None
    q = urllib.parse.urlencode({
        "service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": f"{WORKSPACE}:{PARCEL_LAYER}",
        "outputFormat": "application/json", "srsName": "EPSG:32644", "propertyName": "khasra,area_m2,geom",
        "CQL_FILTER": f"vill_code='{village_code}'",
    })
    try:
        features = json.loads(ows_get(f"/{WORKSPACE}/ows?{q}", timeout=120)).get("features") or []
    except Exception:
        return _read_parcels_local(village_code)
    if not features:
        return gpd.GeoDataFrame({"khasra": [], "area_m2": []}, geometry=[], crs=32644)
    return gpd.GeoDataFrame.from_features(features, crs=32644)[["khasra", "area_m2", "geometry"]]


def _lulc_grid():
    """LULC grid from GeoServer (WCS); returns None if unavailable so caller falls back cleanly."""
    global _LULC_CACHE
    if _LULC_CACHE is not None:
        return _LULC_CACHE
    try:
        data = emission_rasters._lulc()
        with _CACHE_LOCK:
            _LULC_CACHE = data
        return data
    except Exception:
        return None


def _largest_part(geom):
    return max(geom.geoms, key=lambda p: p.area) if geom.geom_type == "MultiPolygon" else geom


def _spread(cand: np.ndarray, n: int, spacing: float) -> np.ndarray:
    """Up to n of the candidate points, kept at least `spacing` apart where possible."""
    picked: list[np.ndarray] = []
    for gap in (spacing, spacing / 2, 0.0):
        for p in cand:
            if len(picked) >= n:
                break
            if not picked or np.min(np.hypot(*(np.array(picked) - p).T)) >= gap:
                picked.append(p)
        if len(picked) >= n:
            break
    return np.array(picked) if picked else np.empty((0, 2))


def _sample_points(area, n: int, spacing: float, rng: np.random.Generator) -> np.ndarray:
    """Up to n random points inside `area`, kept at least `spacing` apart where possible."""
    if n <= 0 or area.is_empty:
        return np.empty((0, 2))
    shapely.prepare(area)
    minx, miny, maxx, maxy = area.bounds
    cand = rng.uniform([minx, miny], [maxx, maxy], size=(max(n * 40, 400), 2))
    return _spread(cand[shapely.contains_xy(area, cand[:, 0], cand[:, 1])], n, spacing)


def _ring(geom, ox: float, oy: float) -> list[tuple[float, float]]:
    return [(round(x - ox, 1), round(y - oy, 1)) for x, y in geom.exterior.coords[:-1]]


def _landcover(polys: np.ndarray):
    """LULC pixels inside the parcels: (per-parcel pixel counts by class, class labels, pixel xy in UTM,
    pixel class labels, pixel area m²), or None when the LULC does not cover the village."""
    grid_data = _lulc_grid()
    if grid_data is None:
        return None
    codes, x0, y0, px, labels, nodata = grid_data
    minx, miny, maxx, maxy = shapely.total_bounds(polys)
    lon, lat = _TO_LONLAT.transform([minx, maxx, minx, maxx], [miny, miny, maxy, maxy])
    h, w = codes.shape
    c0, c1 = max(0, int((min(lon) - x0) / px) - 1), min(w, int((max(lon) - x0) / px) + 2)
    r0, r1 = max(0, int((y0 - max(lat)) / px) - 1), min(h, int((y0 - min(lat)) / px) + 2)
    if c0 >= c1 or r0 >= r1:
        return None
    sub = codes[r0:r1, c0:c1]
    cols, rows = np.meshgrid(np.arange(c0, c1), np.arange(r0, r1))
    ok = sub != nodata
    if not ok.any():
        return None
    ux, uy = _TO_UTM.transform(x0 + (cols[ok] + 0.5) * px, y0 - (rows[ok] + 0.5) * px)
    pixel_cls = sub[ok]
    point_idx, parcel_idx = shapely.STRtree(polys).query(shapely.points(ux, uy), predicate="within")

    label_codes = sorted(labels)
    k_of = {c: i for i, c in enumerate(label_codes)}
    counts = np.zeros((len(polys), len(label_codes)))
    known = np.isin(pixel_cls[point_idx], label_codes)
    np.add.at(counts, (parcel_idx[known], [k_of[c] for c in pixel_cls[point_idx][known]]), 1)

    # Parcels too small to hold a pixel centre take the pixel under their own centre.
    for i in np.flatnonzero(counts.sum(axis=1) == 0):
        cx, cy = shapely.get_coordinates(shapely.point_on_surface(polys[i]))[0]
        plon, plat = _TO_LONLAT.transform(cx, cy)
        c, r = int((plon - x0) / px), int((y0 - plat) / px)
        if 0 <= r < h and 0 <= c < w and codes[r, c] in k_of:
            counts[i, k_of[codes[r, c]]] = 1

    areas = shapely.area(polys)
    if areas[counts.sum(axis=1) > 0].sum() < LULC_MIN_COVER * areas.sum():
        return None
    pixel_m2 = (px * 111_320 * np.cos(np.radians(np.mean(lat)))) * (px * 110_574)
    inside = np.unique(point_idx)
    return (counts, [labels[c] for c in label_codes], np.column_stack([ux, uy])[inside],
            np.array([labels.get(c, "") for c in pixel_cls[inside]]), pixel_m2)


def _boundary_cells(boundary_wkb: bytes) -> tuple[np.ndarray, np.ndarray, object] | None:
    """Splits a WGS84 village boundary polygon into UTM 44N parcel-sized cells when khasra data is absent."""
    geom_wgs84 = shapely.from_wkb(boundary_wkb)
    if geom_wgs84 is None or geom_wgs84.is_empty:
        return None
    from shapely.ops import transform as shp_transform

    boundary_utm = shp_transform(_TO_UTM.transform, geom_wgs84)
    boundary_utm = shapely.make_valid(boundary_utm)
    if boundary_utm.is_empty or boundary_utm.area <= 0:
        return None

    minx, miny, maxx, maxy = boundary_utm.bounds
    step = max(45.0, min(140.0, float(np.sqrt(boundary_utm.area / 90.0))))
    xs = np.arange(minx, maxx, step)
    ys = np.arange(miny, maxy, step)
    cells = []
    for x in xs:
        for y in ys:
            part = shapely.intersection(shapely.box(x, y, x + step, y + step), boundary_utm)
            if part.is_empty:
                continue
            geoms = list(part.geoms) if part.geom_type in ("MultiPolygon", "GeometryCollection") else [part]
            for g in geoms:
                if g.geom_type == "Polygon" and g.area > 1.0:
                    cells.append(shapely.simplify(g, SIMPLIFY_M, preserve_topology=True))
    if not cells:
        cells = [_largest_part(shapely.simplify(boundary_utm, SIMPLIFY_M, preserve_topology=True))]
    polys = np.array([c for c in cells if not c.is_empty and c.area > 0])
    if not len(polys):
        return None
    khasra = np.array([f"zone-{i + 1}" for i in range(len(polys))])
    return polys, khasra, _largest_part(shapely.simplify(boundary_utm, 4.0))


def build_scene(
    village_code: str,
    households: int,
    builtup_ha: float,
    boundary_wgs84_wkb: bytes | None = None,
) -> dict | None:
    cache_key = (village_code, int(households), round(float(builtup_ha), 2))
    cached = _SCENE_CACHE.get(cache_key)
    if cached is not None:
        return cached

    df = _read_parcels(village_code)
    outline_override = None
    if df is not None and not df.empty:
        polys = shapely.simplify(np.array([_largest_part(g) for g in df.geometry]), SIMPLIFY_M, preserve_topology=True)
        keep = ~shapely.is_empty(polys) & (shapely.area(polys) > 0)
        polys, khasra = polys[keep], df["khasra"].to_numpy()[keep]
        scene_source = "Cadastral khasra parcels (varanasi.gpkg, EPSG:32644)"
    elif boundary_wgs84_wkb:
        fallback = _boundary_cells(boundary_wgs84_wkb)
        if not fallback:
            return None
        polys, khasra, outline_override = fallback
        scene_source = "Village boundary polygon (village_boundaries, EPSG:32644)"
    else:
        return None

    if not len(polys):
        return None
    rng = np.random.default_rng(int(village_code) if str(village_code).isdigit() else 0)
    areas = shapely.area(polys)
    minx, miny, maxx, maxy = shapely.total_bounds(polys)
    ox, oy = (minx + maxx) / 2, (miny + maxy) / 2
    xy = shapely.get_coordinates(shapely.centroid(polys))
    n_houses_wanted = min(MAX_HOUSES, households) if households > 0 else 0

    lc = _landcover(polys)
    landcover: dict[str, float] = {}
    if lc:
        counts, class_labels, pix_xy, pix_label, pixel_m2 = lc
        landcover_source = "LULC raster (lulc_priority)"
        dominant = np.array([class_labels[k] for k in counts.argmax(axis=1)])
        uses = np.array([USE_BY_LABEL.get(lab, "land") for lab in dominant])
        uses[counts.sum(axis=1) == 0] = "land"
        b = class_labels.index("Builtup Area") if "Builtup Area" in class_labels else None
        share = counts[:, b] / np.maximum(counts.sum(axis=1), 1) if b is not None else np.zeros(len(polys))
        built = share >= BUILTUP_SHARE
        if not built.any() and share.max() > 0:
            built[share.argmax()] = True
        uses[built] = "builtup"
        for lab in class_labels:
            ha = round(float((pix_label == lab).sum() * pixel_m2 / 1e4), 2)
            if ha > 0:
                landcover[USE_BY_LABEL.get(lab, lab)] = ha
        builtup_m2 = landcover.get("builtup", 0) * 1e4

        # Houses on the built-up pixels themselves (jittered within the pixel), spread evenly.
        bp = pix_xy[pix_label == "Builtup Area"]
        n_houses = n_houses_wanted or min(MAX_HOUSES, len(bp))
        half = np.sqrt(pixel_m2) / 2
        cand = np.repeat(bp, 4, axis=0) + rng.uniform(-half, half, size=(len(bp) * 4, 2))
        rng.shuffle(cand)
        spacing = 0.6 * np.sqrt(max(builtup_m2, 1) / max(n_houses, 1))
        houses = _spread(cand, n_houses, spacing)
        tree_pix = pix_xy[pix_label == "Trees"]
    else:
        landcover_source = "Estimated from parcel density (no LULC coverage)"
        cents = shapely.centroid(polys)
        pairs = shapely.STRtree(cents).query(cents, predicate="dwithin", distance=NEIGHBOUR_M)
        core0 = xy[np.bincount(pairs[0], minlength=len(cents)).argmax()]
        order0 = np.argsort(np.hypot(*(xy - core0).T))
        target = builtup_ha * 1e4 if builtup_ha > 0 else max(households * 120.0, 0.03 * areas.sum())
        n_built = int(min(len(polys), np.searchsorted(np.cumsum(areas[order0]), target) + 1))
        built = np.zeros(len(polys), bool)
        built[order0[:n_built]] = True
        uses = np.where(built, "builtup", "land")
        settlement0 = shapely.union_all(shapely.buffer(polys[built], 0.5))
        n_houses = n_houses_wanted or min(MAX_HOUSES, n_built * 3)
        spacing = 0.6 * np.sqrt(settlement0.area / max(n_houses, 1))
        houses = _sample_points(settlement0, n_houses, spacing, rng)
        builtup_m2 = float(areas[built].sum())
        tree_pix = np.empty((0, 2))

    core = houses.mean(axis=0) if len(houses) else xy[built].mean(axis=0) if built.any() else np.array([ox, oy])
    order = np.argsort(np.hypot(*(xy - core).T))
    open_land = [i for i in order if not built[i] and uses[i] != "water"]

    # Village road: a loop hugging the houses.
    if len(houses) >= 3:
        hull = shapely.concave_hull(shapely.multipoints(houses), ratio=0.4)
    else:
        hull = shapely.union_all(polys[built]) if built.any() else shapely.Point(core)
    route = shapely.simplify(_largest_part(hull.buffer(max(15.0, spacing * 1.5))), 5.0)

    # Grazing ground: rangeland first, then the open land nearest the settlement.
    grazing = [i for i in open_land if uses[i] == "rangeland"] + [i for i in open_land if uses[i] != "rangeland"]
    pasture_ids = []
    for i in grazing:
        pasture_ids.append(i)
        if areas[pasture_ids].sum() >= PASTURE_HA * 1e4 or len(pasture_ids) >= 8:
            break
    pasture = _sample_points(shapely.union_all(polys[pasture_ids]), 36, 8.0, rng) if pasture_ids else houses[:1]
    rest = [i for i in open_land if i not in pasture_ids]
    bare = [i for i in rest if uses[i] == "bare"]
    dump_id = bare[0] if bare else rest[min(2, len(rest) - 1)] if rest else order[-1]
    dump = shapely.get_coordinates(shapely.point_on_surface(polys[dump_id]))[0]
    if len(tree_pix):
        trees = tree_pix[rng.choice(len(tree_pix), size=min(N_TREES, len(tree_pix)), replace=False)]
    elif rest:
        tree_ids = rng.choice(rest, size=min(N_TREES, len(rest)), replace=False, p=areas[rest] / areas[rest].sum())
        trees = shapely.get_coordinates(shapely.point_on_surface(polys[tree_ids]))
    else:
        trees = np.empty((0, 2))

    if outline_override is not None:
        outline = outline_override
    else:
        outline = shapely.union_all(shapely.buffer(polys, 3.0)).buffer(-3.0)
        outline = shapely.simplify(_largest_part(outline), 4.0)

    # Sample DEM elevation grid over the village bounding box
    GRID_N = 15
    xs = np.linspace(minx, maxx, GRID_N)
    ys = np.linspace(miny, maxy, GRID_N)
    elev_grid = np.zeros((GRID_N, GRID_N))
    for r, y in enumerate(ys):
        for c, x in enumerate(xs):
            elev_grid[r, c] = sample_elevation(x, y)

    base_elev = float(np.mean(elev_grid))
    min_elev = float(np.min(elev_grid))
    max_elev = float(np.max(elev_grid))
    relief = float(max_elev - min_elev)
    rel_grid = np.round(elev_grid - base_elev, 2).tolist()

    hph = round(households / len(houses), 2) if households > 0 and len(houses) else 0.0

    # Enhanced 3D houses with elevation and architectural variations
    houses_3d = []
    for i, (hx, hy) in enumerate(houses):
        elev_m = sample_elevation(hx, hy)
        z_rel = round(elev_m - base_elev, 2)
        style = "tiled" if (i % 3 == 0) else "pucca" if (i % 3 == 1) else "homestead"
        stories = 2 if (i % 7 == 0 and hph >= 1.5) else 1
        roof = "gable" if style == "tiled" else "flat"
        rot = round(float(rng.uniform(-0.35, 0.35)), 2)
        houses_3d.append({
            "pos": (round(hx - ox, 1), round(hy - oy, 1), z_rel),
            "elevation_m": round(elev_m, 1),
            "stories": stories,
            "style": style,
            "roof": roof,
            "rot": rot,
        })

    local = lambda pts: [(round(x - ox, 1), round(y - oy, 1)) for x, y in pts]  # noqa: E731
    scene_dict = {
        "village_code": village_code,
        "source": scene_source,
        "landcover_source": landcover_source,
        "landcover_ha": landcover,
        "origin": (round(ox, 1), round(oy, 1)),
        "extent_m": (round(maxx - minx, 1), round(maxy - miny, 1)),
        "parcel_count": int(len(polys)),
        "builtup_est_ha": round(builtup_m2 / 1e4, 2),
        "households_per_house": hph,
        "parcels": [
            {"khasra": k, "area_m2": round(float(a), 1), "use": str(u), "ring": _ring(p, ox, oy)}
            for p, k, a, u in zip(polys, khasra, areas, uses)
        ],
        "outline": _ring(outline, ox, oy),
        "houses": local(houses),
        "route": _ring(route, ox, oy),
        "pasture": local(pasture),
        "dump": (round(dump[0] - ox, 1), round(dump[1] - oy, 1)),
        "trees": local(trees),
        "elevation_source": "UP_DEM (1000m GeoTIFF, EPSG:3395)",
        "elevation_base_m": round(base_elev, 1),
        "elevation_min_m": round(min_elev, 1),
        "elevation_max_m": round(max_elev, 1),
        "elevation_relief_m": round(relief, 2),
        "elevation_grid": rel_grid,
        "houses_3d": houses_3d,
    }
    if lc is not None:
        with _CACHE_LOCK:
            if len(_SCENE_CACHE) >= _SCENE_CACHE_MAX:
                _SCENE_CACHE.pop(next(iter(_SCENE_CACHE)))
            _SCENE_CACHE[cache_key] = scene_dict
    return scene_dict


def cadastral_geojson(scene: dict, village_code: str) -> dict:
    """The scene's khasra parcels (with LULC use) and the dissolved village boundary as WGS84 GeoJSON."""
    ox, oy = scene["origin"]

    def lonlat(ring):
        lon, lat = _TO_LONLAT.transform([x + ox for x, _ in ring], [y + oy for _, y in ring])
        pts = [[round(a, 6), round(b, 6)] for a, b in zip(lon, lat)]
        return pts + pts[:1]

    features = [
        {"type": "Feature", "properties": {"kind": "parcel", "khasra": p["khasra"], "area_m2": p["area_m2"], "use": p["use"]},
         "geometry": {"type": "Polygon", "coordinates": [lonlat(p["ring"])]}}
        for p in scene["parcels"]
    ]
    boundary = factors._village_shapes().get(village_code)
    if boundary is not None and factors.boundary_source(village_code) == "cadastral":
        features.insert(0, {"type": "Feature", "properties": {"kind": "boundary"}, "geometry": json.loads(shapely.to_geojson(boundary))})
    return {"type": "FeatureCollection", "features": features}


class scene_svc:

    async def get_scene(db: AsyncSession, village_code: str):
        v = await village_svc.get_village(db, village_code)
        wkb_raw = await db.scalar(
            select(func.ST_AsBinary(VillageBoundary.geom)).where(VillageBoundary.village_code == village_code)
        )
        if wkb_raw is None:
            try:
                wkb_raw = await db.scalar(
                    text("SELECT ST_AsBinary(geom) FROM india_villages WHERE village_code = :c AND geom IS NOT NULL LIMIT 1"),
                    {"c": village_code},
                )
            except Exception:
                wkb_raw = None
        boundary_wkb = bytes(wkb_raw) if wkb_raw is not None else None
        scene = await run_in_threadpool(
            build_scene, village_code, int(v["total_households"] or 0), float(v["builtup_area_ha"] or 0), boundary_wkb,
        )
        if not scene:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"No parcels or boundary for village {village_code}")
        return scene

    async def get_cadastral(db: AsyncSession, village_code: str) -> dict:
        scene = await scene_svc.get_scene(db, village_code)
        return await run_in_threadpool(cadastral_geojson, scene, village_code)

    async def get_elevation(db: AsyncSession, village_code: str) -> dict:
        scene = await scene_svc.get_scene(db, village_code)
        ox, oy = scene["origin"]
        ex, ey = scene["extent_m"]
        grid = scene.get("elevation_grid", [])
        return {
            "village_code": village_code,
            "source": scene.get("elevation_source", "UP_DEM (1000m GeoTIFF)"),
            "base_elevation_m": scene.get("elevation_base_m", 80.0),
            "min_elevation_m": scene.get("elevation_min_m", 80.0),
            "max_elevation_m": scene.get("elevation_max_m", 80.0),
            "relief_m": scene.get("elevation_relief_m", 0.0),
            "grid_dim": (len(grid), len(grid[0]) if grid else 0),
            "elevation_grid": grid,
            "bounds_m": (-round(ex / 2, 1), -round(ey / 2, 1), round(ex / 2, 1), round(ey / 2, 1)),
            "houses": scene.get("houses_3d", []),
        }
