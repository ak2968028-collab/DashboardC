"""Keeps media/user/uploaded_villages.json in sync with approved/imported village uploads.

When `docker compose down -v` resets the database, script/database/survey/uploaded_villages.py
replays every entry in uploaded_villages.json back into PostgreSQL so approved Pradhan and Admin
uploads survive database rebuilds. When the Admin deletes an uploaded submission, the entry is
removed from both uploaded_villages.json and PostgreSQL (deleting new villages or restoring
baseline villages back to media/data/raw/*.csv).
"""
import csv
import fcntl
import json
import os
import tempfile
from pathlib import Path

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import Boolean, Float, Integer, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.conf.logging.applog import logger
from app.conf.settings import settings
from app.database.crud.village.async_crud import YEARLY_RECORD_MODELS, Village_crud, Village_record_crud
from app.database.models import (
    DEFAULT_YEAR, Demographics, EnergyConsumption, LandUse, LivestockPopulation,
    TransportActivity, Village, WasteManagement, WaterResources,
)

UPLOADED_JSON = settings.MEDIA_DIR / "user" / "uploaded_villages.json"
RAW_DIR = settings.MEDIA_DIR / "data" / "raw"

BASELINE_MODELS: list[tuple[str, type]] = [
    ("land_use.csv", LandUse),
    ("water_resources.csv", WaterResources),
    ("demographics.csv", Demographics),
    ("energy_consumption.csv", EnergyConsumption),
    ("waste_management.csv", WasteManagement),
    ("transport_activity.csv", TransportActivity),
    ("livestock_population.csv", LivestockPopulation),
]


def _entry_key(village_code: str, year: int) -> str:
    return f"{village_code}:{int(year)}"


def _read_store_sync() -> dict:
    if not UPLOADED_JSON.exists():
        return {"entries": {}}
    try:
        data = json.loads(UPLOADED_JSON.read_text(encoding="utf-8"))
        entries = data.get("entries")
        return {"entries": entries if isinstance(entries, dict) else {}}
    except Exception:
        logger.exception("Could not read %s", UPLOADED_JSON)
        return {"entries": {}}


def _write_store_locked(mutate_fn):
    UPLOADED_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(UPLOADED_JSON.parent / ".uploaded_villages.lock", "w", encoding="utf-8") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        store = _read_store_sync()
        result = mutate_fn(store["entries"])
        fd, tmp = tempfile.mkstemp(dir=UPLOADED_JSON.parent, prefix=".uploaded_villages.", suffix=".json")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(store, f, ensure_ascii=False, indent=2)
        os.chmod(tmp, 0o664)
        os.replace(tmp, UPLOADED_JSON)
        return result


def load_uploaded_entries() -> list[dict]:
    """Reads all persisted uploaded village records from media/user/uploaded_villages.json."""
    return list(_read_store_sync()["entries"].values())


def _save_sync(entry: dict):
    key = _entry_key(entry["village_code"], entry["year"])

    def _put(entries: dict):
        entries[key] = entry
        return entry

    _write_store_locked(_put)


def _remove_sync(village_code: str, year: int | None = None) -> int:
    def _del(entries: dict) -> int:
        if year is not None:
            return 1 if entries.pop(_entry_key(village_code, year), None) is not None else 0
        prefix = f"{village_code}:"
        keys = [k for k in entries if k.startswith(prefix)]
        for k in keys:
            del entries[k]
        return len(keys)

    return _write_store_locked(_del)


async def save_uploaded_entry(
    village: dict,
    values: dict,
    year: int = DEFAULT_YEAR,
    submission_id: int | None = None,
    source: str = "form",
    submitted_by: str | None = None,
    reviewed_by: str | None = None,
    reviewed_at: str | None = None,
    review_comment: str | None = None,
    full_values: dict | None = None,
):
    """Persists an approved/imported village update to media/user/uploaded_villages.json."""
    entry = {
        "village_code": str(village["village_code"]),
        "year": int(year),
        "submission_id": submission_id,
        "source": source,
        "submitted_by": submitted_by,
        "reviewed_by": reviewed_by,
        "reviewed_at": reviewed_at,
        "review_comment": review_comment,
        "village": dict(village),
        "values": dict(values),
        "full_values": dict(full_values if full_values is not None else values),
    }
    try:
        await run_in_threadpool(_save_sync, entry)
    except Exception:
        logger.exception("Could not update %s", UPLOADED_JSON)


async def remove_uploaded_entry(village_code: str, year: int | None = None) -> int:
    """Removes persisted upload record(s) for a village from media/user/uploaded_villages.json."""
    try:
        return await run_in_threadpool(_remove_sync, str(village_code), year)
    except Exception:
        logger.exception("Could not delete %s from %s", village_code, UPLOADED_JSON)
        return 0


def _coerce_value(col, raw: str | None):
    if raw is None or raw == "":
        return None
    if isinstance(col.type, Boolean):
        return raw.strip().lower() in ("true", "1", "yes")
    if isinstance(col.type, Integer):
        return int(float(raw))
    if isinstance(col.type, Float):
        return float(raw)
    return raw.strip()


def _read_baseline_rows_sync(village_code: str, year: int) -> tuple[dict | None, dict[type, list[dict]]]:
    """Reads baseline rows for `village_code` from media/data/raw/*.csv (None if village is new)."""
    villages_csv = RAW_DIR / "villages.csv"
    if not villages_csv.exists():
        return None, {}

    village_row: dict | None = None
    with villages_csv.open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if (row.get("village_code") or "").strip() == village_code:
                cols = {c.name: c for c in Village.__table__.columns}
                village_row = {k: _coerce_value(cols[k], row.get(k)) for k in cols if k in row}
                break
    if village_row is None:
        return None, {}

    records: dict[type, list[dict]] = {}
    for filename, model in BASELINE_MODELS:
        csv_path = RAW_DIR / filename
        if not csv_path.exists():
            continue
        is_yearly = model in YEARLY_RECORD_MODELS
        cols = {c.name: c for c in model.__table__.columns}
        matched: list[dict] = []
        with csv_path.open(newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                if (row.get("village_code") or "").strip() != village_code:
                    continue
                if is_yearly and str(row.get("year") or "").strip() != str(year):
                    continue
                matched.append({k: _coerce_value(cols[k], row.get(k)) for k in cols if k in row and k != "village_id"})
        if matched:
            records[model] = matched
    return village_row, records


def is_baseline_village(village_code: str) -> bool:
    """True if `village_code` exists in the base media/data/raw/villages.csv dataset."""
    villages_csv = RAW_DIR / "villages.csv"
    if not villages_csv.exists():
        return False
    with villages_csv.open(newline="", encoding="utf-8") as f:
        return any((row.get("village_code") or "").strip() == str(village_code) for row in csv.DictReader(f))


async def revert_or_delete_uploaded_village(db: AsyncSession, village_code: str, year: int = DEFAULT_YEAR) -> str:
    """Deletes a newly uploaded village from PostgreSQL, or restores a baseline village from data/raw/*.csv."""
    village_row, baseline_records = await run_in_threadpool(_read_baseline_rows_sync, village_code, year)
    if village_row is None:
        await db.execute(delete(Village).where(Village.village_code == village_code))
        return "deleted"

    village_id, _ = await Village_crud(db).upsert_village(village_row)
    for model, rows in baseline_records.items():
        await Village_record_crud(db, model).upsert([{"village_id": village_id, **r} for r in rows])
    return "restored"
