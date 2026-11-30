"""Knowledge base for the AI assistant (the retrieval half of the RAG system).

All chunks are built dynamically from actual project assets and database records—zero hardcoded prose:
  1. Cached/extracted PDF & ORIGI CSV corpus (media/data/raw/rag_corpus_cache.json via script/train_rag.py,
     covering all 13 methodology PDFs, 82 reference research papers/reports/highlights, and 92 original CSVs)
  2. Live Database tables: DatasetMethodology PDFs, ResearchPaper rows, EmissionFactor rows, published BlogPosts,
     and live multi-year Varanasi district/block/sector aggregates (2024, 2025, 2026) reflecting Pradhan updates
  3. Emission raster allocation rules and GeoServer layer descriptions

Retrieval uses BM25 keyword search, fused via Reciprocal Rank Fusion with Ollama dense embeddings when
OLLAMA_EMBED_MODEL is set.
"""
import hashlib
import json
import math
import re
import time
from collections import Counter
from dataclasses import dataclass, field

import httpx
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.service.geoserver_svc import factors as raster_factors
from app.api.service.geoserver_svc.emission_rasters import ALLOCATION, UNIT as RASTER_UNIT
from app.conf.logging.applog import logger
from app.conf.settings import settings
from app.database.crud.village.async_crud import SECTOR_COLUMNS
from app.database.models import Demographics, EmissionFactor, Village, VillageEmissions
from app.database.models.blog import BlogPost
from app.database.models.reference import DatasetMethodology, ResearchPaper

REFRESH_SECONDS = 300
CHUNK_WORDS = 160
CORPUS_CACHE_JSON = settings.MEDIA_DIR / "data" / "raw" / "rag_corpus_cache.json"


@dataclass
class Chunk:
    title: str
    text: str
    source: str
    tokens: list[str] = field(default_factory=list)


_TOKEN = re.compile(r"[a-z0-9]+")
_STOP = set("the a an of and or to in on for is are be by with as at from per this that it its into each which".split())
# Words in almost every question that don't say what it is about; ignored when scoring a query.
_QUERY_STOP = set("""village villages emission emissions show map display which what how why where who when do does did
have has had give me tell about top highest lowest most least many much all list please can could would i we you my our
is are was were there their them 10 5 3 per cent""".split())
_SYNONYMS = {w: "formula" for w in "calculate calculated calculation calculations compute computed estimated estimate".split()}
_SYNONYMS.update({
    "reduce": "mitigation", "lower": "mitigation", "cut": "mitigation",
    "cattle": "livestock", "cows": "cattle", "buffaloes": "buffalo",
    "method": "methodology", "pdf": "methodology", "limitation": "limitations",
})
_KEEP_NUMERIC = {"2006", "2011", "2019", "2023", "2024", "2025", "2026", "727", "820", "1596", "980"}


def tokenize(text: str) -> list[str]:
    return [t for t in _TOKEN.findall(text.lower()) if t not in _STOP]


def _split(title: str, text: str, source: str) -> list[Chunk]:
    words = text.split()
    parts = [" ".join(words[i:i + CHUNK_WORDS]) for i in range(0, max(len(words), 1), CHUNK_WORDS)] or [""]
    return [Chunk(title if len(parts) == 1 else f"{title} ({i + 1})", p, source) for i, p in enumerate(parts)]


def _load_or_build_file_corpus() -> list[dict]:
    if CORPUS_CACHE_JSON.exists():
        try:
            data = json.loads(CORPUS_CACHE_JSON.read_text(encoding="utf-8"))
            if isinstance(data, list) and data:
                return data
        except Exception as e:
            logger.warning("RAG corpus cache read failed (%s); rebuilding", e)
    try:
        from script.train_rag import build_rag_corpus
        return build_rag_corpus()
    except Exception as e:
        logger.warning("Dynamic RAG file corpus build skipped (%s)", e)
        return []


class KnowledgeBase:
    def __init__(self):
        self.chunks: list[Chunk] = []
        self.df: Counter = Counter()
        self.avg_len = 1.0
        self.built_at = 0.0
        self._embeddings: dict[str, list[float]] = {}

    async def ensure(self, db: AsyncSession):
        if self.chunks and time.monotonic() - self.built_at < REFRESH_SECONDS:
            return
        chunks: list[Chunk] = []

        # 1. File-based PDFs (13 Methodology PDFs + 82 Research Papers + ORIGI CSVs)
        file_docs = await run_in_threadpool(_load_or_build_file_corpus)
        seen_sources = set()
        for doc in file_docs:
            seen_sources.add(doc.get("source", ""))
            for c in _split(doc["title"], doc["text"], doc["source"]):
                chunks.append(c)

        # 2. Live DB DatasetMethodology rows (supplements/refreshes file corpus if updated in DB)
        try:
            for m in (await db.execute(select(DatasetMethodology).order_by(DatasetMethodology.id))).scalars():
                src = f"methodology_pdf/{m.slug}"
                if src not in seen_sources:
                    body = f"Domain: {m.domain}. Summary: {m.summary} Formula: {m.formula} Sources: {m.sources} Coverage: {m.coverage} Limitations: {m.limitations} {m.full_text}"
                    chunks.extend(_split(f"Methodology PDF: {m.title}", re.sub(r"\s+", " ", body), src))
        except Exception as e:
            logger.debug("DatasetMethodology DB read skipped: %s", e)

        # 3. Live DB ResearchPapers (guarantees highlights/report markdown indexed even if PDF skipped)
        try:
            for p in (await db.execute(select(ResearchPaper).order_by(ResearchPaper.sort_order))).scalars():
                src = f"research_paper/{p.folder}"
                if src not in seen_sources:
                    body = f"{p.authors} ({p.year}, {p.journal}). {p.description} {p.highlights_md} {p.report_md}"
                    chunks.extend(_split(f"Reference Paper: {p.title}", re.sub(r"[#*_>`\-]+", " ", body), src))
        except Exception as e:
            logger.debug("ResearchPaper DB read skipped: %s", e)

        # 4. Live Multi-Year Database Aggregates (reflects Pradhan & Admin updates immediately)
        try:
            E = VillageEmissions
            years = list((await db.execute(select(E.year).distinct().order_by(E.year))).scalars())
            for yr in years:
                tot = (await db.execute(
                    select(
                        func.count(E.id),
                        func.coalesce(func.sum(Demographics.total_residents), 0),
                        func.coalesce(func.sum(E.total_co2e_t_yr), 0),
                        func.coalesce(func.avg(E.per_capita_co2e_kg_yr), 0),
                        *[func.coalesce(func.sum(col), 0) for col in SECTOR_COLUMNS.values()],
                    )
                    .select_from(E)
                    .outerjoin(Demographics, and_(Demographics.village_id == E.village_id, Demographics.year == E.year))
                    .where(E.year == yr)
                )).one()
                sector_txt = ", ".join(f"{name}: {float(tot[4 + i]):,.1f} t" for i, name in enumerate(SECTOR_COLUMNS))
                chunks.append(Chunk(
                    f"Varanasi District Summary ({yr})",
                    f"Live database totals for year {yr}: {int(tot[0])} villages modeled, {int(tot[1]):,} residents, "
                    f"total emissions {float(tot[2]):,.1f} t CO2e/yr (mean per capita {float(tot[3]):,.1f} kg CO2e/yr). "
                    f"Sectoral breakdown: {sector_txt}.",
                    f"database/summary_{yr}",
                ))
        except Exception as e:
            logger.warning("RAG live summary query failed: %s", e)

        # 5. Active Emission Factors from DB
        try:
            for f in (await db.execute(select(EmissionFactor))).scalars():
                chunks.append(Chunk(
                    f"Emission factor: {f.activity}",
                    f"{f.sector} sector, {f.activity} ({f.fuel_or_source}): {f.emission_factor} kg per {f.unit}, gas {f.gas}, "
                    f"CO2e multiplier {f.co2e_factor}. Source: {f.reference_source or 'n/a'} ({f.publication_year or 'n/a'}).",
                    "emission_factors",
                ))
        except Exception as e:
            logger.debug("EmissionFactor DB read skipped: %s", e)

        # 6. Raster Allocation & GeoServer Layers
        for key, (title, column, weights) in ALLOCATION.items():
            basis = ", ".join(f"{label} {w:.0%}" for label, w in weights.items()) or "sum of all source rasters"
            chunks.append(Chunk(
                f"Emission raster: {title}",
                f"Raster layer emission_{key} ({title}) maps inventory column {column} in {RASTER_UNIT}. Land cover weights: {basis}.",
                "rasters",
            ))
        try:
            for r in await run_in_threadpool(raster_factors.list_factors):
                if r.get("description"):
                    chunks.append(Chunk(f"Map layer: {r['title']}", f"{r['layer']} ({r['group']}): {r['description']}", "rasters"))
        except Exception:
            logger.debug("GeoServer layer descriptions unavailable for RAG")

        # 7. Published Blog Posts
        try:
            rows = await db.execute(select(BlogPost.title, BlogPost.body, BlogPost.slug).where(BlogPost.published.is_(True)))
            for title, body, slug in rows:
                chunks.extend(_split(f"Blog: {title}", re.sub(r"[#*_>`-]+", " ", body or ""), f"blog/{slug}"))
        except Exception as e:
            logger.debug("BlogPost DB read skipped: %s", e)

        for c in chunks:
            c.tokens = tokenize(f"{c.title} {c.text}")
        self.chunks = chunks
        self.df = Counter(t for c in chunks for t in set(c.tokens))
        self.avg_len = sum(len(c.tokens) for c in chunks) / max(len(chunks), 1)
        self.built_at = time.monotonic()

    def _bm25(self, query: str, k1=1.4, b=0.75) -> list[float]:
        q = [_SYNONYMS.get(t, t) for t in tokenize(query) if t not in _QUERY_STOP and (not t.isdigit() or t in _KEEP_NUMERIC)]
        n = len(self.chunks)
        scores = []
        for c in self.chunks:
            tf = Counter(c.tokens)
            s = 0.0
            for t in q:
                if t in tf:
                    idf = math.log(1 + (n - self.df[t] + 0.5) / (self.df[t] + 0.5))
                    s += idf * tf[t] * (k1 + 1) / (tf[t] + k1 * (1 - b + b * len(c.tokens) / self.avg_len))
            scores.append(s)
        return scores

    async def _embed(self, texts: list[str]) -> list[list[float]]:
        async with httpx.AsyncClient(timeout=120) as client:
            r = await client.post(
                f"{settings.OLLAMA_URL}/api/embed",
                json={"model": settings.OLLAMA_EMBED_MODEL, "input": texts},
            )
            r.raise_for_status()
            return r.json()["embeddings"]

    async def _semantic(self, query: str) -> list[float] | None:
        if not settings.OLLAMA_EMBED_MODEL:
            return None
        try:
            keys = [hashlib.sha1(f"{c.title}\n{c.text}".encode()).hexdigest() for c in self.chunks]
            missing = [i for i, k in enumerate(keys) if k not in self._embeddings]
            if missing:
                # Batch embed in slices of 64 to keep Ollama HTTP payloads bounded
                for start in range(0, len(missing), 64):
                    batch = missing[start:start + 64]
                    vectors = await self._embed([f"{self.chunks[i].title}. {self.chunks[i].text}" for i in batch])
                    self._embeddings.update({keys[i]: v for i, v in zip(batch, vectors)})
            qvec = (await self._embed([query]))[0]
            qnorm = math.sqrt(sum(x * x for x in qvec)) or 1.0
            scores = []
            for k in keys:
                v = self._embeddings[k]
                vnorm = math.sqrt(sum(x * x for x in v)) or 1.0
                scores.append(sum(a * b for a, b in zip(qvec, v)) / (qnorm * vnorm))
            return scores
        except Exception as e:
            logger.warning("Assistant semantic search failed (%s); falling back to BM25", e)
            return None

    async def search(self, db: AsyncSession, query: str, k: int = 4) -> list[dict]:
        await self.ensure(db)
        bm25 = self._bm25(query)
        sem = await self._semantic(query)
        if sem is None:
            ranked = sorted(enumerate(bm25), key=lambda x: -x[1])
            picked = [i for i, s in ranked[:k] if s > 0]
            return [{"title": self.chunks[i].title, "text": self.chunks[i].text,
                     "source": self.chunks[i].source, "score": round(bm25[i], 2)} for i in picked]

        def ranks(scores):
            order = sorted(range(len(scores)), key=lambda i: -scores[i])
            return {i: r for r, i in enumerate(order, start=1)}

        rb, rs = ranks(bm25), ranks(sem)
        rrf = sorted(range(len(self.chunks)), key=lambda i: -(1 / (60 + rb[i]) + 1 / (60 + rs[i])))
        return [{"title": self.chunks[i].title, "text": self.chunks[i].text,
                 "source": self.chunks[i].source, "score": round(bm25[i], 2)} for i in rrf[:k]]


knowledge_base = KnowledgeBase()
