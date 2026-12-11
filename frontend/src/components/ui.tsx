"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, FileText, Info, X } from "lucide-react";
import { useMethodologies } from "@/lib/api";
import {
  CARBON_COMPOSITE_METHODOLOGY, FALLBACK_METHODOLOGY_MAP, type MethodologyInfo,
} from "@/lib/methodologies";
import type { VillageDetails } from "@/lib/types";
import { useDashboard } from "./DashboardContext";

/** Resolves a methodology slug (from DB via API, or static fallback from the 13 PDFs). */
export function useMethodology(slug?: string): MethodologyInfo | null {
  const { data } = useMethodologies();
  if (!slug) return null;
  if (slug === "carbon_inventory") return CARBON_COMPOSITE_METHODOLOGY;
  const fromApi = data?.find((m) => m.slug === slug);
  return fromApi ?? FALLBACK_METHODOLOGY_MAP[slug] ?? null;
}

/** Interactive (i) tag displaying PDF-sourced methodology, formula, sources, coverage & limitations. */
export function InfoTag({
  slug,
  note,
  compact = false,
}: {
  slug: string;
  note?: string;
  compact?: boolean;
}) {
  const info = useMethodology(slug);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!info) return null;

  return (
    <>
      <button
        type="button"
        className={`info-tag-btn ${compact ? "is-compact" : ""}`}
        title={`Methodology (${info.pdf_filename})`}
        aria-label={`Methodology info: ${info.title}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        <Info size={compact ? 12 : 14} />
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="info-modal-backdrop" onClick={() => setOpen(false)} role="presentation">
            <div
              className="info-modal"
              role="dialog"
              aria-modal="true"
              aria-label={info.title}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="info-modal-head">
                <div>
                  <span className="info-modal-domain">{info.domain}</span>
                  <span className="info-modal-status">{info.status_badge}</span>
                  <h4>{info.title}</h4>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Close methodology dialog"
                  onClick={() => setOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="info-modal-body">
                {note && (
                  <div className="info-modal-note">
                    <b>Variable Note:</b> {note}
                  </div>
                )}
                <div className="info-modal-block">
                  <div className="info-modal-label">Methodology Summary</div>
                  <p>{info.summary}</p>
                </div>
                <div className="info-modal-block">
                  <div className="info-modal-label">Formula &amp; Computation</div>
                  <pre className="info-modal-formula">{info.formula}</pre>
                </div>
                <div className="info-modal-grid">
                  <div className="info-modal-block">
                    <div className="info-modal-label">Primary Data Sources</div>
                    <p>{info.sources}</p>
                  </div>
                  <div className="info-modal-block">
                    <div className="info-modal-label">District Coverage &amp; Null Rule</div>
                    <p>{info.coverage}</p>
                  </div>
                </div>
                <div className="info-modal-block is-warn">
                  <div className="info-modal-label">Limitations &amp; Caveats</div>
                  <p>{info.limitations}</p>
                </div>
              </div>
              <div className="info-modal-foot">
                <span className="info-modal-pdfname">
                  <FileText size={14} /> {info.pdf_filename}
                </span>
                <div className="info-modal-actions">
                  <a
                    href={info.pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn primary"
                  >
                    <ExternalLink size={14} /> Open Source PDF
                  </a>
                  <button type="button" className="btn" onClick={() => setOpen(false)}>
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

/** Section heading under the page hero; a leading emoji in plain-text titles is dropped for the cleaner look. */
export function PageTitle({ children, infoSlug, infoNote }: { children: ReactNode; infoSlug?: string; infoNote?: string }) {
  const text = typeof children === "string" ? children.replace(/^[^\p{L}\p{N}]+/u, "") : children;
  return (
    <h2 className="page-title">
      <span>{text}</span>
      {infoSlug && <InfoTag slug={infoSlug} note={infoNote} />}
    </h2>
  );
}

export function Badge({ kind, children }: { kind: "observed" | "derived"; children: ReactNode }) {
  return <span className={`badge badge-${kind}`}>{children}</span>;
}

/** Bordered KPI card. */
export function MetricCard({
  label, value, sub, color, infoSlug, infoNote,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  color?: string;
  infoSlug?: string;
  infoNote?: string;
}) {
  return (
    <div className="metric-card" style={color ? ({ borderLeftColor: color, "--accent": color } as CSSProperties) : undefined}>
      <div className="metric-label info-label-row">
        <span>{label}</span>
        {infoSlug && <InfoTag slug={infoSlug} note={infoNote} compact />}
      </div>
      <div className="metric-val">{value}</div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}

/** Plain label/value statistic. */
export function Stat({
  label, value, infoSlug, infoNote,
}: {
  label: string;
  value: ReactNode;
  infoSlug?: string;
  infoNote?: string;
}) {
  return (
    <div className="stat">
      <div className="stat-label info-label-row">
        <span>{label}</span>
        {infoSlug && <InfoTag slug={infoSlug} note={infoNote} compact />}
      </div>
      <div className="stat-val">{value}</div>
    </div>
  );
}

export function Grid({ cols, children }: { cols: number; children: ReactNode }) {
  return <div className={`grid grid-${cols}`}>{children}</div>;
}

export function Card({
  title, children, infoSlug, infoNote,
}: {
  title?: ReactNode;
  children: ReactNode;
  infoSlug?: string;
  infoNote?: string;
}) {
  return (
    <section className="card">
      {title && (
        <h5 className="card-title info-label-row">
          <span>{title}</span>
          {infoSlug && <InfoTag slug={infoSlug} note={infoNote} compact />}
        </h5>
      )}
      {children}
    </section>
  );
}

export function Alert({ kind, children }: { kind: "info" | "success" | "warning" | "error"; children: ReactNode }) {
  return <div className={`alert ${kind}`}>{children}</div>;
}

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  numeric?: boolean;
  infoSlug?: string;
  infoNote?: string;
}

export function DataTable<T>({ rows, columns, rowKey }: { rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.numeric ? "num" : undefined}>
                <span className="th-inner">
                  <span>{c.label}</span>
                  {c.infoSlug && <InfoTag slug={c.infoSlug} note={c.infoNote} compact />}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? "num" : undefined}>
                  {c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Unified looping video loader (/icon/Carbon.mp4) used across all dashboard loading states. */
export function CarbonLoader({
  label = "Loading…",
  compact = false,
  className = "",
}: {
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`loading carbon-loader ${compact ? "is-compact" : ""} ${className}`.trim()}
      role="status"
      aria-live="polite"
    >
      <video
        className="carbon-loader-video"
        src="/icon/Carbon.mp4"
        autoPlay
        loop
        muted
        playsInline
        disablePictureInPicture
        aria-hidden="true"
      />
      {label && <span className="carbon-loader-label">{label}</span>}
    </div>
  );
}

/** Renders children only once the active village has loaded. */
export function WithVillage({ children }: { children: (v: VillageDetails) => ReactNode }) {
  const { activeVillage, selectedPlace, districtCode, areaLabel } = useDashboard();
  if (!districtCode) {
    return <Alert kind="info">Choose a <b>state</b> and <b>district</b> above, then a village.</Alert>;
  }
  if (selectedPlace && !selectedPlace.survey) {
    return (
      <Alert kind="warning">
        <b>{selectedPlace.village_name}</b>{areaLabel && <> ({areaLabel})</>} has no inventory data on the dashboard yet
        {!!selectedPlace.population_2011 && <> · Census 2011 population {selectedPlace.population_2011.toLocaleString()}</>}.
        {" "}Pick a village marked with modelled data, or sign in as a village supervisor to submit this village&apos;s data.
      </Alert>
    );
  }
  if (!activeVillage) return <CarbonLoader label="Loading village…" />;
  return <>{children(activeVillage)}</>;
}
