"""Replays website-approved & admin-imported village uploads from media/user/uploaded_villages.json."""
import os
import sys
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import engine  # noqa: E402
from app.api.service.submission_svc.fields import record_rows, with_derived  # noqa: E402
from app.api.service.submission_svc.media_store import load_uploaded_entries  # noqa: E402
from app.database.models import (  # noqa: E402
    CensusVillage, DataSubmission, LandUse, User, Village, WaterResources,
)
from app.database.models.user import STATUS_APPROVED  # noqa: E402


def _upsert_sync(conn, model, rows: list[dict]):
    table = model.__table__
    conflict = ["village_id"] if model in (LandUse, WaterResources) else ["village_id", "year"]
    for row in rows:
        stmt = insert(table).values(**row)
        stmt = stmt.on_conflict_do_update(
            index_elements=conflict,
            set_={k: stmt.excluded[k] for k in row if k not in conflict},
        )
        conn.execute(stmt)


def load_uploaded_to_db():
    entries = load_uploaded_entries()
    if not entries:
        print("No saved uploads in media/user/uploaded_villages.json; skipping.")
        return

    with engine.begin() as conn:
        user_ids = dict(conn.execute(select(User.username, User.id)).all())
        census_codes = set(conn.execute(select(CensusVillage.village_code)).scalars())

        applied = 0
        for entry in entries:
            village_data = dict(entry["village"])
            code = str(village_data["village_code"])
            year = int(entry.get("year") or 2025)

            stmt = insert(Village).values(**village_data)
            stmt = stmt.on_conflict_do_update(
                index_elements=["village_code"],
                set_={k: stmt.excluded[k] for k in village_data if k != "village_code"},
            ).returning(Village.id)
            village_id = conn.execute(stmt).scalar_one()

            merged = with_derived(dict(entry.get("full_values") or entry.get("values") or {}))
            for model, row in record_rows(village_id, merged, year=year).items():
                _upsert_sync(conn, model, [row])

            if code in census_codes:
                has_approved = conn.execute(
                    select(DataSubmission.id).where(
                        DataSubmission.village_code == code,
                        DataSubmission.status == STATUS_APPROVED,
                    )
                ).first()
                if not has_approved:
                    reviewed_at = entry.get("reviewed_at")
                    conn.execute(insert(DataSubmission).values(
                        village_code=code,
                        submitted_by=user_ids.get(entry.get("submitted_by") or ""),
                        source=entry.get("source") or "form",
                        values=entry.get("values") or {},
                        status=STATUS_APPROVED,
                        review_comment=entry.get("review_comment"),
                        reviewed_by=user_ids.get(entry.get("reviewed_by") or ""),
                        reviewed_at=datetime.fromisoformat(reviewed_at) if reviewed_at else datetime.now(),
                    ))
            applied += 1

    print(f"{applied} saved upload(s) from uploaded_villages.json applied to the database.")


if __name__ == "__main__":
    load_uploaded_to_db()
