"""Research papers and dataset methodologies of the References page, read from the database or CSV fallback."""
import csv
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import undefer

from app.conf.logging.applog import logger
from app.conf.settings import BASE_DIR, settings
from app.database.models.reference import DatasetMethodology, ResearchPaper, ResearchPaperFile

ORIGI_DIR = settings.MEDIA_DIR / "data" / "ORIGI"
METHODOLOGY_CSV = settings.MEDIA_DIR / "data" / "raw" / "dataset_methodologies.csv"

# API file type -> stored documents, in order of preference
FILE_TYPES = {
    "paper": ("paper",),
    "ppt": ("ppt", "ppt_pdf"),
    "ppt_pdf": ("ppt_pdf", "ppt"),
    "report": ("report",),
    "highlights": ("highlights",),
}
# Response field -> stored document whose file name it reports (None when the paper has no such document)
FILE_FIELDS = {"paper_file": "paper", "ppt_file": "ppt", "ppt_pdf": "ppt_pdf", "report_file": "report",
               "highlights_file": "highlights"}


class ReferenceService:

    @staticmethod
    async def list_papers(db: AsyncSession) -> list[dict[str, Any]]:
        papers = (await db.execute(select(ResearchPaper).order_by(ResearchPaper.sort_order))).scalars().all()
        rows = (await db.execute(select(ResearchPaperFile.paper_id, ResearchPaperFile.file_type,
                                        ResearchPaperFile.filename))).all()
        names: dict[int, dict[str, str]] = {}
        for paper_id, file_type, filename in rows:
            names.setdefault(paper_id, {})[file_type] = filename
        return [{
            "id": p.folder, "folder": p.folder, "title": p.title, "authors": p.authors, "year": p.year,
            "journal": p.journal, "doi": p.doi or "", "description": p.description,
            **{field: names.get(p.id, {}).get(file_type) for field, file_type in FILE_FIELDS.items()},
            "metrics": p.metrics or [], "points": p.points or [],
            "highlights_md": p.highlights_md, "report_md": p.report_md,
        } for p in papers]

    @staticmethod
    async def get_file(db: AsyncSession, folder: str, file_type: str) -> ResearchPaperFile | None:
        """The document of a paper for an API file type (paper | ppt | ppt_pdf | report | highlights), with its bytes."""
        wanted = FILE_TYPES.get(file_type.lower())
        if not wanted:
            return None
        rows = (await db.execute(
            select(ResearchPaperFile).options(undefer(ResearchPaperFile.data))
            .join(ResearchPaper).where(ResearchPaper.folder == folder, ResearchPaperFile.file_type.in_(wanted))
        )).scalars().all()
        by_type = {r.file_type: r for r in rows}
        return next((by_type[t] for t in wanted if t in by_type), None)

    @staticmethod
    async def get_markdown(db: AsyncSession, folder: str, kind: str) -> str | None:
        """The paper's key highlights (kind='highlights') or simplified report (kind='report') as markdown; None for an
        unknown paper."""
        column = ResearchPaper.highlights_md if kind == "highlights" else ResearchPaper.report_md
        return (await db.execute(select(column).where(ResearchPaper.folder == folder))).scalar_one_or_none()

    @staticmethod
    def _csv_methodologies() -> list[dict[str, Any]]:
        csv_path = METHODOLOGY_CSV if METHODOLOGY_CSV.exists() else (BASE_DIR / "media" / "data" / "raw" / "dataset_methodologies.csv")
        if not csv_path.exists():
            return []
        with csv_path.open("r", encoding="utf-8", newline="") as f:
            return [
                {
                    "slug": row["slug"],
                    "domain": row["domain"],
                    "title": row["title"],
                    "pdf_filename": Path(row["pdf_relpath"]).name if row.get("pdf_relpath") else f"{row['slug']}.pdf",
                    "pdf_relpath": row["pdf_relpath"],
                    "summary": row["summary"],
                    "formula": row["formula"],
                    "sources": row["sources"],
                    "coverage": row["coverage"],
                    "limitations": row["limitations"],
                    "status_badge": row["status_badge"],
                    "pdf_url": f"/api/references/methodologies/{row['slug']}/pdf",
                }
                for row in csv.DictReader(f)
            ]

    @staticmethod
    async def list_methodologies(db: AsyncSession, domain: str | None = None) -> list[dict[str, Any]]:
        """Methodology summaries extracted from the 13 dataset PDFs for frontend (i) info-tags."""
        rows = []
        try:
            rows = (await db.execute(select(DatasetMethodology).order_by(DatasetMethodology.id))).scalars().all()
        except Exception as e:
            logger.warning("DatasetMethodology query failed (%s); falling back to CSV", e)
        if rows:
            items = [
                {
                    "slug": m.slug,
                    "domain": m.domain,
                    "title": m.title,
                    "pdf_filename": Path(m.pdf_relpath).name if m.pdf_relpath else f"{m.slug}.pdf",
                    "pdf_relpath": m.pdf_relpath,
                    "summary": m.summary,
                    "formula": m.formula,
                    "sources": m.sources,
                    "coverage": m.coverage,
                    "limitations": m.limitations,
                    "status_badge": m.status_badge,
                    "pdf_url": f"/api/references/methodologies/{m.slug}/pdf",
                }
                for m in rows
            ]
        else:
            items = ReferenceService._csv_methodologies()
        return [m for m in items if not domain or m["domain"] == domain]

    @staticmethod
    async def get_methodology_pdf(db: AsyncSession, slug: str) -> tuple[Path, str] | None:
        """Resolves the source methodology PDF path on disk safely for inline browser display."""
        row = None
        try:
            row = (await db.execute(select(DatasetMethodology).where(DatasetMethodology.slug == slug))).scalar_one_or_none()
        except Exception as e:
            logger.warning("DatasetMethodology PDF lookup failed (%s); falling back to CSV", e)
        rel = row.pdf_relpath if row else next(
            (m["pdf_relpath"] for m in ReferenceService._csv_methodologies() if m["slug"] == slug), None
        )
        if not rel:
            return None
        filename = Path(rel).name
        for base in (ORIGI_DIR, BASE_DIR / "media" / "data" / "ORIGI"):
            root = base.resolve()
            candidate = (root / rel).resolve()
            if root in candidate.parents and candidate.is_file():
                return candidate, filename
        return None


reference_svc = ReferenceService()
