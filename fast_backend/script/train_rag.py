"""Builds the dynamic RAG training corpus cache (media/data/raw/rag_corpus_cache.json) from:
  1. All methodology PDFs in media/data/ORIGI/ (+ dataset_methodologies.csv metadata)
  2. All Research Papers, Simplified Reports, Key Highlights & PPT PDFs in media/Research_paper/
  3. All 92 original multi-year CSV datasets in media/data/ORIGI/

Zero hardcoded prose: every RAG document comes directly from the PDFs, markdowns, references, and ORIGI CSVs.
Usage (from fast_backend/): python -m script.train_rag
"""
from __future__ import annotations

import csv
import json
import os
import re
import subprocess
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
MEDIA_DIR = Path(os.environ.get("MEDIA_DIR", str(BASE_DIR / "media")))
ORIGI_DIR = MEDIA_DIR / "data" / "ORIGI"
RAW_DIR = MEDIA_DIR / "data" / "raw"
PAPERS_DIR = MEDIA_DIR / "Research_paper"
OUTPUT_JSON = RAW_DIR / "rag_corpus_cache.json"

MAX_PDF_WORDS = 4500  # keep per-PDF corpus clean & compact for fast BM25 / Ollama embedding


def extract_pdf_text(pdf_path: Path) -> str:
    """Extracts plain text from a PDF using pdftotext if available, returning cleaned text."""
    try:
        res = subprocess.run(
            ["pdftotext", "-layout", str(pdf_path), "-"],
            capture_output=True,
            text=True,
            timeout=25,
            check=False,
        )
        if res.returncode == 0 and res.stdout:
            text = re.sub(r"\s+", " ", res.stdout).strip()
            words = text.split()
            if len(words) > MAX_PDF_WORDS:
                text = " ".join(words[:MAX_PDF_WORDS])
            return text
    except FileNotFoundError:
        pass
    except Exception:
        pass
    return ""


def collect_methodology_docs() -> list[dict]:
    """Reads structured methodology metadata + live PDF text from media/data/ORIGI."""
    docs = []
    meta_by_rel: dict[str, dict] = {}
    csv_path = RAW_DIR / "dataset_methodologies.csv"
    if csv_path.exists():
        with csv_path.open("r", encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                meta_by_rel[row.get("pdf_relpath", "")] = row

    for pdf_path in sorted(ORIGI_DIR.rglob("*.pdf")):
        rel = str(pdf_path.relative_to(ORIGI_DIR))
        row = meta_by_rel.get(rel, {})
        live_text = extract_pdf_text(pdf_path) or row.get("full_text", "")
        parts = [f"PDF file: {rel}."]
        for key, label in (
            ("domain", "Domain"),
            ("status_badge", "Classification"),
            ("summary", "Summary"),
            ("formula", "Formula"),
            ("sources", "Sources"),
            ("coverage", "Coverage"),
            ("limitations", "Limitations"),
        ):
            if row.get(key):
                parts.append(f"{label}: {row[key]}")
        if live_text:
            parts.append(re.sub(r"\s+", " ", live_text).strip())
        docs.append({
            "title": f"Methodology PDF: {row.get('title') or pdf_path.stem}",
            "source": f"methodology_pdf/{row.get('slug') or pdf_path.stem}",
            "text": " ".join(parts),
        })
    return docs


def collect_research_paper_docs() -> list[dict]:
    """Indexes metadata, markdown highlights/reports, and PDF text from media/Research_paper."""
    docs = []
    ref_file = PAPERS_DIR / "references.json"
    entries = json.loads(ref_file.read_text(encoding="utf-8")) if ref_file.exists() else []
    for entry in entries:
        folder_name = entry.get("folder", "")
        folder = PAPERS_DIR / folder_name
        if not folder.is_dir():
            continue
        title = entry.get("title") or folder_name
        header_parts = [
            f"Research paper ({entry.get('year', 'n/a')}) in {entry.get('journal', 'journal n/a')}.",
            f"Authors: {entry.get('authors', 'n/a')}.",
            entry.get("description") or "",
        ]
        for pt in entry.get("points") or []:
            if isinstance(pt, dict):
                header_parts.append(f"{pt.get('title', '')}: {pt.get('text', '')}")

        for md_path in (
            folder / "key_highlights.md",
            folder / "4_Key_Highlights" / "key_highlights.md",
            folder / "report.md",
            folder / "1_Simplified_Report" / "report.md",
        ):
            if md_path.is_file():
                clean_md = re.sub(r"[#*_>`\-|]+", " ", md_path.read_text(encoding="utf-8", errors="ignore"))
                header_parts.append(re.sub(r"\s+", " ", clean_md).strip())

        # Prefer simplified report / key highlights PDFs first, then the main paper PDF
        pdf_candidates = [
            folder / "1_Simplified_Report" / "Simplified_Report.pdf",
            folder / "4_Key_Highlights" / "Key_Highlights.pdf",
            folder / "2_Summary_PPT" / "Summary.pdf",
            *sorted(folder.glob("*.pdf")),
        ]
        seen_pdf = set()
        for pdf in pdf_candidates:
            if pdf.is_file() and pdf not in seen_pdf:
                seen_pdf.add(pdf)
                pdf_text = extract_pdf_text(pdf)
                if pdf_text:
                    header_parts.append(f"[{pdf.name}] {pdf_text}")
                    break  # include concise extracted PDF content without bloating context

        body = re.sub(r"\s+", " ", " ".join(p for p in header_parts if p)).strip()
        if body:
            docs.append({
                "title": f"Reference Paper: {title}",
                "source": f"research_paper/{folder_name}",
                "text": body,
            })
    return docs


def _summarize_csv(csv_path: Path, rel_base: Path) -> str:
    rel = str(csv_path.relative_to(rel_base))
    with csv_path.open("r", encoding="utf-8", errors="replace", newline="") as f:
        reader = csv.DictReader(f)
        cols = reader.fieldnames or []
        if not cols:
            return ""
        num_stats: dict[str, list[float]] = {c: [] for c in cols if not any(k in c.lower() for k in ("code", "name", "block", "lat", "lon", "flag", "note", "status"))}
        row_count = 0
        for row in reader:
            row_count += 1
            for col in num_stats:
                raw = (row.get(col) or "").strip()
                if raw in ("", "NA", "N/A", "null", "None"):
                    continue
                try:
                    num_stats[col].append(float(raw))
                except ValueError:
                    pass
    stat_bits = []
    for col, vals in list(num_stats.items())[:14]:
        if vals:
            stat_bits.append(
                f"{col} (n={len(vals)}/{row_count}, sum={sum(vals):,.1f}, mean={sum(vals)/len(vals):,.2f}, min={min(vals):,.2f}, max={max(vals):,.2f})"
            )
    cols_str = ", ".join(cols[:20]) + ("..." if len(cols) > 20 else "")
    stats_str = "; ".join(stat_bits) if stat_bits else "categorical/metadata columns"
    return f"File {rel}: {row_count} rows. Columns: {cols_str}. Numeric summary: {stats_str}."


def collect_origi_csv_docs() -> list[dict]:
    """Profiles every original dataset folder in media/data/ORIGI/ and normalized tables in media/data/raw/."""
    docs = []
    for domain_dir in sorted(p for p in ORIGI_DIR.iterdir() if p.is_dir()):
        lines = []
        for csv_path in sorted(domain_dir.rglob("*.csv")):
            summary = _summarize_csv(csv_path, ORIGI_DIR)
            if summary:
                lines.append(summary)
        if lines:
            docs.append({
                "title": f"Original Dataset ({domain_dir.name})",
                "source": f"origi_data/{domain_dir.name}",
                "text": " ".join(lines),
            })

    # Include emission_factors.csv summary from media/config/
    ef_path = MEDIA_DIR / "config" / "emission_factors.csv"
    if ef_path.exists():
        lines = []
        with ef_path.open("r", encoding="utf-8", newline="") as f:
            for r in csv.DictReader(f):
                lines.append(f"{r.get('sector')}: {r.get('activity')} ({r.get('fuel_or_source')}) = {r.get('emission_factor')} kg per {r.get('unit')} [{r.get('gas')}, {r.get('reference_source')} {r.get('publication_year')}]")
        if lines:
            docs.append({
                "title": "Configured IPCC & CEA Emission Factors",
                "source": "config/emission_factors.csv",
                "text": " ; ".join(lines),
            })
    return docs


def build_rag_corpus() -> list[dict]:
    docs = []
    docs.extend(collect_methodology_docs())
    docs.extend(collect_research_paper_docs())
    docs.extend(collect_origi_csv_docs())
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(docs, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"RAG corpus built: {len(docs)} documents -> {OUTPUT_JSON} ({OUTPUT_JSON.stat().st_size / 1024:.1f} KB)")
    return docs


if __name__ == "__main__":
    build_rag_corpus()
