"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight, BookOpen, ChevronRight, Database, ExternalLink, FileText, Info, Map as MapIcon, Newspaper, X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { postDate } from "@/components/blog/BlogCard";
import { ALL_BLOCKS, useDashboard } from "@/components/DashboardContext";
import type { MapClass } from "@/components/HomeMap";
import CarbonPhotoAlbum from "@/components/CarbonPhotoAlbum";
import MiniVideo, { type VideoItem } from "@/components/MiniVideo";
import { CarbonLoader, InfoTag } from "@/components/ui";
import { useBlogPosts, useBlocks, useSummary } from "@/lib/api";
import { fmt, num } from "@/lib/format";
import type { NumericKey, Village } from "@/lib/types";

// Leaflet needs the browser window, so the map is client-only.
const HomeMap = dynamic(() => import("@/components/HomeMap"), {
  ssr: false,
  loading: () => <div className="home-map-wrap"><CarbonLoader compact className="home-map-loading" label="Loading map…" /></div>,
});

// Files in public/vedio/.
const VIDEOS: VideoItem[] = [
  {
    src: "/vedio/gemini_generated_video_86ec48a4.mp4",
    poster: "/vedio/smoke_to_solar_poster.webp",
    title: "From smoke to a green future",
    source: "AI-generated with Google Gemini",
    durationSec: 10,
    loop: true,
    caption: "Smoke and parched land give way to solar farms and green, low-carbon settlements — the change this dashboard helps villages measure and plan.",
  },
  {
    src: "/vedio/vidssave.com Watch One Year Of Carbon Emissions Take Over The Planet 1080P.mp4",
    poster: "/vedio/carbon_year_poster.webp",
    title: "One year of carbon emissions",
    source: "TIME · footage NASA & Getty Images",
    durationSec: 152,
    hasAudio: true,
    caption: "NASA visualisations of a year of carbon dioxide moving through Earth's atmosphere — emissions from every source, villages included, mix into one shared atmosphere.",
  },
];

// Emission sources (village inventory columns) with Carbon Lab colours & PDF methodology slug.
const SOURCES: { key: string; col: NumericKey; label: string; color: string; slug: string }[] = [
  { key: "firewood", col: "firewood_co2e_t_yr", label: "Firewood", color: "#8d6e63", slug: "firewood" },
  { key: "buffalo", col: "buffalo_co2e_t_yr", label: "Buffalo", color: "#d84315", slug: "cattle_buffalo" },
  { key: "cattle", col: "cattle_co2e_t_yr", label: "Cattle", color: "#ef6c00", slug: "cattle_buffalo" },
  { key: "electricity", col: "electricity_co2e_t_yr", label: "Grid electricity", color: "#f9a825", slug: "electricity" },
  { key: "waste", col: "waste_co2e_t_yr", label: "Solid waste", color: "#8e24aa", slug: "solid_waste" },
  { key: "lpg", col: "lpg_co2e_t_yr", label: "LPG", color: "#5c8fd6", slug: "lpg" },
  { key: "transport", col: "transport_co2e_t_yr", label: "Transport", color: "#e53935", slug: "transport" },
  { key: "goat", col: "goat_sheep_co2e_t_yr", label: "Goats & Sheep", color: "#c0ca33", slug: "goats" },
];
const LEVELS: MapClass[] = [
  { key: "high", label: "High (top third)", color: "#c62828" },
  { key: "medium", label: "Medium", color: "#fb8c00" },
  { key: "low", label: "Low (bottom third)", color: "#43a047" },
];
type ColorBy = "dominant" | "total" | "per_capita";
const COLOR_BY: { key: ColorBy; label: string }[] = [
  { key: "total", label: "Total emission level" },
  { key: "dominant", label: "Largest emission source" },
  { key: "per_capita", label: "Per-capita emission level" },
];

const dominant = (v: Village) => SOURCES.reduce((a, b) => (num(v[b.col]) > num(v[a.col]) ? b : a));

/** Tercile cut points of a value across villages. */
function terciles(values: number[]): [number, number] {
  const s = [...values].sort((a, b) => a - b);
  return [s[Math.floor(s.length / 3)] ?? 0, s[Math.floor((2 * s.length) / 3)] ?? 0];
}
const levelOf = (v: number, [lo, hi]: [number, number]) => (v >= hi ? "high" : v >= lo ? "medium" : "low");

const RESOURCES: Record<"guidance" | "project" | "other", { title: string; note?: string; href: string }[]> = {
  guidance: [
    { title: "IPCC 2006 Guidelines — Energy (Vol. 2)", note: "Stationary & mobile combustion factors", href: "https://www.ipcc-nggip.iges.or.jp/public/2006gl/vol2.html" },
    { title: "IPCC 2006 Guidelines — AFOLU (Vol. 4)", note: "Livestock enteric fermentation & manure", href: "https://www.ipcc-nggip.iges.or.jp/public/2006gl/vol4.html" },
    { title: "IPCC 2006 Guidelines — Waste (Vol. 5)", note: "Solid waste disposal", href: "https://www.ipcc-nggip.iges.or.jp/public/2006gl/vol5.html" },
  ],
  project: [
    { title: "Methodology & emission factors", note: "Factors used for every village", href: "/settings" },
    { title: "Village reports", note: "Download a PDF summary for any village", href: "/reports" },
    { title: "Data sources & disclaimer", note: "Where the data comes from and its limits", href: "/disclaimer" },
  ],
  other: [
    { title: "CEA CO₂ Baseline Database", href: "https://cea.nic.in/cdm-co2-baseline-database/?lang=en" },
    { title: "Namami Gange (NMCG)", href: "https://nmcg.nic.in" },
    { title: "Central Pollution Control Board", href: "https://cpcb.nic.in" },
    { title: "Ministry of Jal Shakti", href: "https://jalshakti-dowr.gov.in" },
  ],
};

type InsightTab = "sources" | "blocks" | "percapita";
const INSIGHT_TABS: { key: InsightTab; label: string; col: string; unit: string; note: string }[] = [
  { key: "sources", label: "By source", col: "Emission source", unit: "t CO₂e / yr", note: "Select a source to highlight its top-third villages on the map" },
  { key: "blocks", label: "By block", col: "Block", unit: "t CO₂e / yr", note: "Select a block to filter the map" },
  { key: "percapita", label: "Per person", col: "kg CO₂e per person / yr", unit: "Villages", note: "Select a range to highlight those villages on the map" },
];

/** Villages highlighted on the map; everything else is greyed out. */
interface Focus { id: string; label: string; test: (v: Village) => boolean }

const PC_EDGES = [0, 150, 200, 250, 300, 350, 400, Infinity];

/** Ranked table with an inline share bar; rows are selectable when `onPick` is given. */
function RankTable({ rows, colLabel, unit, total, active, onPick }: {
  rows: { key: string; label: string; value: number; color?: string; infoSlug?: string }[];
  colLabel: string; unit: string; total: number; active?: string | null; onPick: (key: string) => void;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <table className="wb-table">
      <thead>
        <tr><th>{colLabel}</th><th className="bar">Share</th><th className="num">{unit}</th><th className="num pct">%</th><th aria-hidden /></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className={active === r.key ? "active" : ""} tabIndex={0} aria-selected={active === r.key}
            onClick={() => onPick(r.key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(r.key); } }}>
            <td className="name">
              <span className="th-inner">
                {r.color && <i className="wb-dot" style={{ background: r.color }} />}
                <span>{r.label}</span>
                {r.infoSlug && <InfoTag slug={r.infoSlug} compact />}
              </span>
            </td>
            <td className="bar">
              <span>
                <b style={{
                  width: `${Math.max(4, (r.value / max) * 100)}%`,
                  background: r.color ? `linear-gradient(90deg, ${r.color}, ${r.color}bb)` : "linear-gradient(90deg, #10b981, #38bdf8)",
                }} />
              </span>
            </td>
            <td className="num">{fmt(r.value)}</td>
            <td className="num pct">{fmt(total ? (r.value / total) * 100 : 0, 0)}%</td>
            <td className="go"><ChevronRight size={14} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function OverviewPage() {
  const router = useRouter();
  const { allVillages, setSelectedCode, year } = useDashboard();
  const { data: s } = useSummary(year);
  const { data: blocks = [] } = useBlocks();
  const { data: posts = [] } = useBlogPosts(3);
  const [block, setBlock] = useState(ALL_BLOCKS);
  const [colorBy, setColorBy] = useState<ColorBy>("total");
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [insight, setInsight] = useState<InsightTab>("sources");

  const pool = useMemo(() => (block === ALL_BLOCKS ? allVillages : allVillages.filter((v) => v.block_name === block)), [allVillages, block]);
  const cuts = useMemo(() => ({
    total: terciles(allVillages.map((v) => num(v.total_co2e_t_yr))),
    per_capita: terciles(allVillages.map((v) => num(v.per_capita_co2e_kg_yr))),
  }), [allVillages]);
  // Top-third cut point of each source across villages.
  const sourceCuts = useMemo(() => new Map(SOURCES.map((x) => [x.key, terciles(allVillages.map((v) => num(v[x.col])))[1]])), [allVillages]);

  const legend: MapClass[] = colorBy === "dominant" ? SOURCES.map((x) => ({ key: x.key, label: x.label, color: x.color })) : LEVELS;
  const classOf = (v: Village) => colorBy === "dominant" ? dominant(v).key
    : levelOf(num(colorBy === "total" ? v.total_co2e_t_yr : v.per_capita_co2e_kg_yr), cuts[colorBy]);
  const classes = useMemo(() => new Map(pool.map((v) => {
    const top = dominant(v);
    const tooltip = `<b>${v.village_name}</b><br>${v.block_name}<br>Total: <b>${fmt(v.total_co2e_t_yr, 1)} t CO₂e/yr</b>`
      + `<br>Per person: ${fmt(v.per_capita_co2e_kg_yr, 0)} kg/yr<br>Largest source: ${top.label}`;
    return [v.village_code, { cls: classOf(v), tooltip }];
  })), [pool, colorBy, cuts]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const { cls } of classes.values()) c.set(cls, (c.get(cls) ?? 0) + 1);
    return c;
  }, [classes]);
  const focusCodes = useMemo(() => focus ? new Set(pool.filter(focus.test).map((v) => v.village_code)) : null, [focus, pool]);

  // Per-capita distribution across all villages (kg CO2e / person / yr).
  const histogram = useMemo(() => PC_EDGES.slice(0, -1).map((lo, i) => {
    const hi = PC_EDGES[i + 1];
    return {
      key: String(lo), lo, hi, range: hi === Infinity ? `${lo}+ kg` : `${lo}–${hi} kg`,
      villages: allVillages.filter((v) => num(v.per_capita_co2e_kg_yr) >= lo && num(v.per_capita_co2e_kg_yr) < hi).length,
    };
  }), [allVillages]);
  // Village count, population-weighted per-person figure and top emitters for the villages in view.
  const overview = useMemo(() => {
    const t = pool.reduce((a, v) => a + num(v.total_co2e_t_yr), 0);
    const people = pool.reduce((a, v) => a + num(v.total_residents), 0);
    const top = [...pool].sort((x, y) => num(y.total_co2e_t_yr) - num(x.total_co2e_t_yr)).slice(0, 5);
    return { total: t, people, perCapita: people ? (t * 1000) / people : 0, top };
  }, [pool]);
  const pickedVillage = allVillages.find((v) => v.village_code === picked);
  const openVillage = (code: string, page = "/carbon") => {
    setSelectedCode(code);
    router.push(page);
  };
  const showMap = () => document.querySelector(".wb-map-split")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  /** Highlight villages on the map (clicking the active highlight again clears it). */
  const toggleFocus = (f: Focus, scroll = false) => {
    setFocus((cur) => (cur?.id === f.id ? null : f));
    if (scroll && focus?.id !== f.id) showMap();
  };
  const focusSource = (key: string) => {
    const src = SOURCES.find((x) => x.key === key);
    const hi = sourceCuts.get(key) ?? 0;
    if (src) toggleFocus({ id: `src:${key}`, label: `Top third for ${src.label.toLowerCase()}`, test: (v) => num(v[src.col]) >= hi }, false);
  };
  const changeColorBy = (c: ColorBy) => {
    setColorBy(c);
    setFocus((cur) => (cur?.id.startsWith("cls:") ? null : cur));
  };

  if (!s) return <CarbonLoader label="Loading district summary…" />;
  const sectors = [...s.sector_emissions].sort((a, b) => b.co2e_t_yr - a.co2e_t_yr);
  const blockRows = [...s.block_emissions].sort((a, b) => b.total_co2e_t_yr - a.total_co2e_t_yr);
  const districtPerCapita = s.total_population ? (s.total_co2e_t_yr * 1000) / s.total_population : s.mean_per_capita_co2e_kg_yr;

  return (
    <div className="home">
      {/* ── Hero ── */}
      <section className="home-hero">
        <div className="home-hero-inner">
          <h1>Explore Village Carbon Emissions in Varanasi</h1>
          <p>
            An interactive tool for Pradhans, planners and researchers: village-level greenhouse gas inventories built from
            modelled estimates using secondary data (Census 2011, Livestock Census 2019), cadastral maps and IPCC methods
            across all 8 CD blocks and Sadar of the district.
          </p>
          <dl className="home-stats">
            <div><dd>{year}</dd><dt>Inventory year</dt></div>
            <div><dd>{fmt(s.total_villages)}</dd><dt title="1,295 Census 2011 rural villages + 39 Sadar urban/peri-urban units">Villages &amp; units</dt></div>
            <div><dd>{fmt(s.total_co2e_t_yr / 1000, 0)}k</dd><dt>t CO₂e / year</dt></div>
            <div><dd>{s.block_emissions.length === 9 ? "8 + 1" : fmt(s.block_emissions.length)}</dd><dt title="8 CD blocks (Census 2011) + Sadar (urban/tehsil units)">CD blocks + Sadar</dt></div>
            <div><dd>{fmt(districtPerCapita, 0)}</dd><dt>kg CO₂e per person</dt></div>
          </dl>
          <div className="home-hero-cards">
            <div className="home-hero-card">
              <div>
                <h2>Village Emission Inventory</h2>
                <p>Sector-by-sector emissions, maps and comparisons for each of the {fmt(s.total_villages)} villages.</p>
              </div>
              <Link href="/map" className="home-explore">Explore <ArrowRight size={16} /></Link>
            </div>
            <div className="home-hero-card">
              <div>
                <h2>Carbon Lab 3D</h2>
                <p>Try clean cooking, solar or composting and watch the effect on a 3D model and emission map of the village.</p>
              </div>
              <Link href="/visualize" className="home-explore">Explore <ArrowRight size={16} /></Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Unified 3-column Spatial & Analytical Workbench (below hero) ── */}
      <section className="home-workbench" id="explore" aria-label="Spatial Carbon Explorer and Analytics">
        <div className="wb-grid">
          {/* ── Column 1: Spatial Carbon Explorer Map + Summary ── */}
          <div className="wb-card wb-map-card">
            <div className="wb-card-head">
              <div>
                <span className="wb-eyebrow">SPATIAL CARBON EXPLORER {year}:</span>
                <h2 className="wb-title info-label-row">
                  <span>Village Emissions Across Varanasi</span>
                  <InfoTag slug="carbon_inventory" compact />
                </h2>
                <p className="wb-sub">Modelled estimates (Census 2011, Livestock Census 2019), IPCC Tier-1 inventories, and cadastral polygons across 8 blocks + Sadar (1,295 rural villages + 39 urban/peri-urban units).</p>
              </div>
              <div className="wb-head-controls">
                <label className="wb-pill-select">
                  <span className="sr-only">Block</span>
                  <select value={block} onChange={(e) => setBlock(e.target.value)}>
                    <option value={ALL_BLOCKS}>All areas ({blocks.length === 9 ? "8 blocks + Sadar" : blocks.length})</option>
                    {blocks.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </label>
                <label className="wb-pill-select">
                  <span className="sr-only">Colour villages by</span>
                  <select value={colorBy} onChange={(e) => changeColorBy(e.target.value as ColorBy)}>
                    {COLOR_BY.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </label>
              </div>
            </div>

            <div className="wb-filter-bar">
              <div className="wb-filter-left">
                <span className="wb-filter-tag">FILTER</span>
                <span className="wb-count-pill"><b>{fmt(pool.length)}</b> villages · {year}</span>
                {focus && (
                  <button type="button" className="wb-focus-chip" onClick={() => setFocus(null)} title="Clear highlight">
                    <span className="wb-focus-dot" />{focus.label}<b>{fmt(focusCodes?.size ?? 0)}</b><X size={12} />
                  </button>
                )}
              </div>
              <div className="wb-filter-actions">
                <Link href="/carbon" className="wb-btn-ghost"><Database size={13} /> Data Table</Link>
                <Link href="/map" className="wb-btn-emerald"><MapIcon size={13} /> GIS Workbench</Link>
              </div>
            </div>

            <div className="wb-map-split">
              <div className="wb-map-frame">
                <HomeMap classes={classes} legend={legend} onSelect={setPicked} picked={picked} focus={focusCodes}
                  styleKey={`${block}|${colorBy}|${pool.length}|${focus?.id ?? ""}`} />
              </div>
              <VillageInfo village={pickedVillage} level={pickedVillage ? levelOf(num(pickedVillage.per_capita_co2e_kg_yr), cuts.per_capita) : null}
                onOpen={(page) => pickedVillage && openVillage(pickedVillage.village_code, page)} onClose={() => setPicked(null)}
                year={year}
                empty={<AreaOverview title={block === ALL_BLOCKS ? "Varanasi district" : block.includes("Sadar") ? block : `${block} block`} year={year} villages={pool.length} {...overview} onPick={setPicked} />} />
            </div>

            <div className="wb-legend">
              <span className="wb-legend-title">{COLOR_BY.find((c) => c.key === colorBy)!.label}</span>
              <div className="wb-legend-items">
                {legend.map((l) => {
                  const id = `cls:${colorBy}:${l.key}`;
                  return (
                    <button key={l.key} type="button" aria-pressed={focus?.id === id} className={focus?.id === id ? "active" : focus ? "muted" : ""}
                      onClick={() => toggleFocus({ id, label: l.label, test: (v) => classOf(v) === l.key }, false)}>
                      <i style={{ background: l.color }} />{l.label}<small>{fmt(counts.get(l.key) ?? 0)}</small>
                    </button>
                  );
                })}
              </div>
              <span className="wb-legend-info" tabIndex={0}>
                <Info size={13} /> Method
                <span role="tooltip">
                  IPCC 2006 Tier-1 factors applied to {year} activity data.
                  {colorBy !== "dominant" && " Levels split villages into thirds."} Census 2011 polygons.
                </span>
              </span>
            </div>
          </div>

          {/* ── Column 2: District Analytics & Emission Insights ── */}
          <div className="wb-card wb-analytics-card" id="insights">
            <div className="wb-card-head">
              <div>
                <span className="wb-eyebrow">DISTRICT ANALYTICS {year}:</span>
                <h2 className="wb-title info-label-row">
                  <span>District Emission Insights</span>
                  <InfoTag slug="carbon_inventory" compact />
                </h2>
              </div>
              <div className="wb-filter-actions">
                <Link href="/ranking" className="wb-btn-ghost">Ranking</Link>
                <Link href="/sectors" className="wb-btn-ghost">Sectors</Link>
              </div>
            </div>

            <div className="wb-insight-bar">
              <div className="wb-tabs" role="tablist" aria-label="Breakdown">
                {INSIGHT_TABS.map((t) => (
                  <button key={t.key} type="button" role="tab" aria-selected={insight === t.key} className={insight === t.key ? "active" : ""}
                    onClick={() => setInsight(t.key)}>{t.label}</button>
                ))}
              </div>
              <span className="wb-card-note">{INSIGHT_TABS.find((t) => t.key === insight)!.note}</span>
            </div>

            <div className="wb-table-wrap">
              {(() => {
                const t = INSIGHT_TABS.find((x) => x.key === insight)!;
                if (insight === "sources") return (
                  <RankTable colLabel={t.col} unit={t.unit} total={s.total_co2e_t_yr}
                    rows={sectors.map((x) => {
                      const src = SOURCES.find((o) => x.sector.toLowerCase().includes(o.key));
                      return { key: src?.key ?? x.sector, label: x.sector, value: x.co2e_t_yr, color: src?.color, infoSlug: src?.slug ?? "carbon_inventory" };
                    })}
                    active={focus?.id.startsWith("src:") ? focus.id.slice(4) : null} onPick={focusSource} />
                );
                if (insight === "blocks") return (
                  <RankTable colLabel={t.col} unit={t.unit} total={s.total_co2e_t_yr} active={block}
                    rows={blockRows.map((x) => ({ key: x.block_name, label: x.block_name, value: x.total_co2e_t_yr }))}
                    onPick={(b) => { setBlock(b === block ? ALL_BLOCKS : b); }} />
                );
                return (
                  <RankTable colLabel={t.col} unit={t.unit} total={allVillages.length}
                    rows={histogram.map((h) => ({ key: h.key, label: h.range, value: h.villages, color: "#38bdf8" }))}
                    active={focus?.id.startsWith("pc:") ? focus.id.slice(3) : null}
                    onPick={(key) => {
                      const h = histogram.find((x) => x.key === key)!;
                      toggleFocus({ id: `pc:${key}`, label: `${h.range} per person`, test: (v) => num(v.per_capita_co2e_kg_yr) >= h.lo && num(v.per_capita_co2e_kg_yr) < h.hi }, false);
                    }} />
                );
              })()}
            </div>

            <div className="wb-analytics-foot">
              <div>
                <small>Top source</small>
                <b>{sectors[0]?.sector} ({fmt(s.total_co2e_t_yr ? (sectors[0]?.co2e_t_yr / s.total_co2e_t_yr) * 100 : 0, 0)}%)</b>
              </div>
              <div>
                <small>Highest block</small>
                <b>{blockRows[0]?.block_name}</b>
              </div>
              <div>
                <small>Avg / person</small>
                <b>{fmt(districtPerCapita, 0)} kg</b>
              </div>
            </div>
          </div>

          {/* ── Column 3: Video + Methodology Tiles + Data Transparency CTA ── */}
          <div className="wb-side-col" id="learn">
            <div className="wb-card wb-video-card">
              <MiniVideo videos={VIDEOS} compact />
            </div>

            <div className="wb-card wb-links-card">
              <div className="wb-links-head">
                <h3>Methodology, References &amp; Field Updates</h3>
              </div>
              <div className="wb-links-grid">
                <a className="wb-tile" href={RESOURCES.guidance[0].href} target="_blank" rel="noopener noreferrer">
                  <BookOpen size={14} />
                  <span>IPCC Guidance <ExternalLink size={11} /></span>
                </a>
                <Link className="wb-tile" href="/settings">
                  <FileText size={14} />
                  <span>Methodology &amp; Data</span>
                </Link>
                <Link className="wb-tile" href="/references">
                  <Database size={14} />
                  <span>Research Papers</span>
                </Link>
                <Link className="wb-tile" href="/blog">
                  <Newspaper size={14} />
                  <span>Latest Updates{posts.length ? ` (${posts.length})` : ""}</span>
                </Link>
              </div>
              {posts[0] && (
                <Link href={`/blog/${posts[0].slug}`} className="wb-latest-post">
                  <Newspaper size={13} />
                  <span>{posts[0].title}</span>
                  <small>{postDate(posts[0])}</small>
                </Link>
              )}
            </div>

            <div className="wb-card wb-transparency-card">
              <span className="wb-eyebrow">DATA TRANSPARENCY</span>
              <h4>Every variable backed by PDF methodology</h4>
              <Link href="/settings" className="wb-btn-emerald">
                Explore Factsheets &amp; PDFs <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Visual Carbon Atlas: Causes, Reduce & Policy Album ── */}
      <CarbonPhotoAlbum />
    </div>
  );
}

/** Default state of the map side panel: totals and top emitters for the villages in view. */
function AreaOverview({ title, year, villages, total, people, perCapita, top, onPick }: {
  title: string; year: number; villages: number; total: number; people: number; perCapita: number; top: Village[]; onPick: (code: string) => void;
}) {
  return (
    <>
      <div className="home-info-head-row">
        <div>
          <small>District / Block Summary · {year}</small>
          <h3>{title}</h3>
        </div>
        <InfoTag slug="carbon_inventory" compact />
      </div>
      <dl className="home-info-kpis">
        <div><dt className="info-label-row">Villages <InfoTag slug="total_area" compact /></dt><dd>{fmt(villages)}</dd></div>
        <div><dt className="info-label-row">t CO₂e / yr <InfoTag slug="carbon_inventory" compact /></dt><dd>{fmt(total)}</dd></div>
        <div><dt className="info-label-row">Residents <InfoTag slug="demography" compact /></dt><dd>{fmt(people)}</dd></div>
        <div><dt className="info-label-row">kg / person <InfoTag slug="carbon_inventory" compact /></dt><dd>{fmt(perCapita, 0)}</dd></div>
      </dl>
      <b className="home-info-h">Highest-emitting villages ({year})</b>
      <ol className="home-info-top">
        {top.map((v) => (
          <li key={v.village_code}>
            <button type="button" onClick={() => onPick(v.village_code)}>
              <span>{v.village_name}</span><em>{fmt(v.total_co2e_t_yr, 0)} t</em><ChevronRight size={14} />
            </button>
          </li>
        ))}
      </ol>
      <p className="home-info-hint"><MapIcon size={14} /> Click any village polygon on the map to inspect its source breakdown.</p>
    </>
  );
}

/** Right-hand panel of the home map: details of the clicked village. */
function VillageInfo({ village: v, level, year, onOpen, onClose, empty }: {
  village?: Village; level: string | null; year: number; onOpen: (page: string) => void; onClose: () => void; empty: ReactNode;
}) {
  if (!v) return <aside className="home-info">{empty}</aside>;
  const total = num(v.total_co2e_t_yr);
  const rows = SOURCES.map((s) => ({ ...s, t: num(v[s.col]) })).sort((a, b) => b.t - a.t);
  return (
    <aside className="home-info">
      <button type="button" className="home-info-close" onClick={onClose} aria-label="Close village details"><X size={15} /></button>
      <small>{v.block_name} block · {v.year ?? year}</small>
      <h3>{v.village_name}</h3>
      <dl className="home-info-kpis">
        <div><dt className="info-label-row">t CO₂e / yr <InfoTag slug="carbon_inventory" compact /></dt><dd>{fmt(total, 0)}</dd></div>
        <div><dt className="info-label-row">kg / person <InfoTag slug="carbon_inventory" compact /></dt><dd>{fmt(v.per_capita_co2e_kg_yr, 0)}{level && <span className={`home-level ${level}`}>{level}</span>}</dd></div>
        <div><dt className="info-label-row">Residents <InfoTag slug="demography" compact /></dt><dd>{fmt(v.total_residents)}</dd></div>
        <div><dt className="info-label-row">Area <InfoTag slug="total_area" compact /></dt><dd>{fmt(v.total_area_ha, 0)} ha</dd></div>
      </dl>
      <b className="home-info-h">Emissions by source (8 categories)</b>
      <ul className="home-info-src">
        {rows.map((r) => (
          <li key={r.key}>
            <span className="th-inner">{r.label} <InfoTag slug={r.slug} compact /></span>
            <span className="home-info-bar"><i style={{ width: `${total ? (r.t / total) * 100 : 0}%`, background: r.color }} /></span>
            <span>{fmt(r.t, 0)} t</span>
          </li>
        ))}
      </ul>
      <div className="home-info-actions">
        <button type="button" className="btn primary" onClick={() => onOpen("/carbon")}>Carbon Profile</button>
        <button type="button" className="btn" onClick={() => onOpen("/visualize")}>Carbon Lab 3D</button>
      </div>
    </aside>
  );
}
