from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession


class CrudBase:
    def __init__(self, db: AsyncSession, Model=None):
        self.db = db
        self.Model = Model

    async def get_all(self):
        result = await self.db.execute(select(self.Model).order_by(self.Model.id))
        return result.scalars().all()

    async def count(self) -> int:
        return await self.db.scalar(select(func.count()).select_from(self.Model))

    async def upsert_many(self, rows: list[dict], conflict_cols: str | list[str]):
        """INSERT ... ON CONFLICT (conflict_cols) DO UPDATE for a batch of rows."""
        if not rows:
            return
        cols = [conflict_cols] if isinstance(conflict_cols, str) else list(conflict_cols)
        stmt = insert(self.Model)
        updates = {c: stmt.excluded[c] for c in rows[0] if c not in (*cols, "id")}
        stmt = stmt.on_conflict_do_update(index_elements=cols, set_={**updates, "modified_at": func.now()})
        await self.db.execute(stmt, rows)
