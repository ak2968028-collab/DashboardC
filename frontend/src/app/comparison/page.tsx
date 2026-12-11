"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Link2,
  MapPin,
  RotateCcw,
  Table2,
  X,
} from "lucide-react";
import { QUALITATIVE, SimpleBarChart } from "@/components/charts";
import { useDashboard, villageLabel } from "@/components/DashboardContext";
import type { Basemap, SwipeLayer } from "@/components/SwipeMap";
import { VillageCombobox } from "@/components/VillageSelector";
import { CarbonLoader, InfoTag } from "@/components/ui";
import { useEmissionGrid, useVillage, useVillages } from "@/lib/api";
import { fmt, fmtOpt, num } from "@/lib/format";
import type { Village } from "@/lib/types";

// Leaflet needs the browser window, so the maps are client-only.
const DualMaps = dynamic(() => import("@/components/SwipeMap"), {
  ssr: false,
  loading: () => <CarbonLoader className="dual-map-loading" label="Loading side-by-side comparison maps…" />,
});

const LAYERS: { key: SwipeLayer; label: string }[] = [
  { key: "total", label: "Total emissions (t CO₂e/ha/yr)" },
  { key: "firewood", label: "Firewood" },
  { key: "livestock", label: "Livestock" },
  { key: "electricity", label: "Grid electricity" },
  { key: "waste", label: "Solid waste" },
  { key: "lpg", label: "LPG" },
  { key: "transport", label: "Motorbike petrol" },
  { key: "landcover", label: "Land cover (khasra parcels)" },
  { key: "none", label: "Boundary only" },
];

const LANDCOVER_LEGEND = [
  ["Built-up", "#d9c7a5"],
  ["Cropland", "#aed581"],
  ["Trees", "#2e7d32"],
  ["Water", "#4fc3f7"],
  ["Rangeland", "#c0a96e"],
  ["Bare ground", "#bcaaa4"],
];

const MAX_VILLAGES = 5;

const MATRIX: { label: string; key: keyof Village; decimals?: number; infoSlug?: string }[] = [
  { label: "Block", key: "block_name" },
  { label: "Residents", key: "total_residents", decimals: 0, infoSlug: "demography" },
  { label: "Households", key: "total_households", decimals: 0, infoSlug: "demography" },
  { label: "Total Area (ha)", key: "total_area_ha", decimals: 2, infoSlug: "total_area" },
  { label: "Built-up (ha)", key: "builtup_area_ha", decimals: 2, infoSlug: "builtup_area" },
  { label: "Agricultural (ha)", key: "agri_area_ha", decimals: 2, infoSlug: "agricultural_area" },
  { label: "Water Bodies (ha)", key: "total_water_area_ha", decimals: 2, infoSlug: "water_resources" },
  { label: "LPG (kg/mo)", key: "lpg_monthly_kg", decimals: 1, infoSlug: "lpg" },
  { label: "Firewood (kg/mo)", key: "firewood_monthly_kg", decimals: 1, infoSlug: "firewood" },
  { label: "Electricity (kWh/mo)", key: "electricity_monthly_kwh", decimals: 1, infoSlug: "electricity" },
  { label: "Solid Waste (kg/mo)", key: "waste_monthly_kg", decimals: 1, infoSlug: "solid_waste" },
  { label: "Motorbikes", key: "motorbikes_count", decimals: 0, infoSlug: "transport" },
  { label: "Petrol (L/mo)", key: "petrol_monthly_litres", decimals: 1, infoSlug: "transport" },
  { label: "Cows / Cattle", key: "cows_count", decimals: 0, infoSlug: "cattle_buffalo" },
  { label: "Buffaloes", key: "buffalo_count", decimals: 0, infoSlug: "cattle_buffalo" },
  { label: "Total Livestock", key: "total_livestock", decimals: 0, infoSlug: "cattle_buffalo" },
  { label: "Total Carbon (t/yr)", key: "total_co2e_t_yr", decimals: 2, infoSlug: "carbon_inventory" },
  { label: "Per Capita (kg/yr)", key: "per_capita_co2e_kg_yr", decimals: 2, infoSlug: "carbon_inventory" },
];

export default function ComparisonPage() {
  const {
    allVillages,
    filteredVillages,
    states,
    districts,
    subdistricts,
    blocks,
    stateCode,
    districtCode,
    subdistrictCode,
    blockName,
    setStateCode,
    setDistrictCode,
    setSubdistrictCode,
    setBlockName,
    selectedCode,
    year,
    setYear,
    availableYears,
    showCodes,
  } = useDashboard();

  const [compareMode, setCompareMode] = useState<"villages" | "years">("years");
  const [sameVillageCode, setSameVillageCode] = useState<string>("");
  const [leftYear, setLeftYear] = useState<number>(2024);
  const [rightYear, setRightYear] = useState<number>(2025);

  const [codes, setCodes] = useState<string[]>([]);
  const [layer, setLayer] = useState<SwipeLayer>("total");
  const [basemap, setBasemap] = useState<Basemap>("streets");
  const [syncZoom, setSyncZoom] = useState(true);

  // SCALGO 3-pane workbench state
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [rightTab, setRightTab] = useState<"chart" | "matrix">("chart");
  const [showHelp, setShowHelp] = useState(false);
  const [openSections, setOpenSections] = useState({
    location: true,
    villages: true,
    multi: true,
  });

  // Ensure year-wise pickers align with available years when loaded.
  useEffect(() => {
    if (availableYears.length >= 2) {
      if (!availableYears.includes(leftYear)) setLeftYear(availableYears[0]);
      if (!availableYears.includes(rightYear)) setRightYear(availableYears[1]);
    }
  }, [availableYears, leftYear, rightYear]);

  // Default: active village + next surveyed village
  useEffect(() => {
    if (codes.length || !selectedCode) return;
    const pool = filteredVillages.length ? filteredVillages : allVillages;
    const other = pool.find((v) => v.village_code !== selectedCode) ?? allVillages.find((v) => v.village_code !== selectedCode);
    setCodes(other ? [selectedCode, other.village_code] : [selectedCode]);
  }, [selectedCode, filteredVillages, allVillages, codes.length]);

  const byCode = useMemo(() => new Map(allVillages.map((v) => [v.village_code, v])), [allVillages]);
  const pool = filteredVillages.length ? filteredVillages : allVillages;

  useEffect(() => {
    if (!sameVillageCode) {
      const initial = selectedCode || pool[0]?.village_code || allVillages[0]?.village_code;
      if (initial) setSameVillageCode(initial);
    }
  }, [sameVillageCode, selectedCode, pool, allVillages]);

  // Year-specific village datasets for Same-Village Year-Wise comparison
  const { data: leftYearVillages = [] } = useVillages(leftYear);
  const { data: rightYearVillages = [] } = useVillages(rightYear);
  const targetCode = sameVillageCode || selectedCode || pool[0]?.village_code || "";
  const { data: targetDetails } = useVillage(compareMode === "years" && targetCode ? targetCode : null, rightYear);

  const leftSameVillage = useMemo(
    () => leftYearVillages.find((v) => v.village_code === targetCode),
    [leftYearVillages, targetCode],
  );
  const rightSameVillage = useMemo(
    () => rightYearVillages.find((v) => v.village_code === targetCode),
    [rightYearVillages, targetCode],
  );

  const chosenVillages = codes.map((c) => byCode.get(c)).filter((v): v is Village => !!v);
  const available = pool.filter((v) => !codes.includes(v.village_code));

  const isYears = compareMode === "years";
  const left = isYears ? leftSameVillage : chosenVillages[0];
  const right = isYears ? rightSameVillage : chosenVillages[1];
  const chosen = useMemo(() => (isYears ? [left, right].filter((v): v is Village => !!v) : chosenVillages), [isYears, left, right, chosenVillages]);

  const { data: legendGrid } = useEmissionGrid(left?.village_code ?? null);
  const legend = layer !== "landcover" && layer !== "none" ? (legendGrid?.legends[layer] ?? []).filter((l) => l.opacity > 0) : [];

  const setSlot = (i: number, code: string) => {
    const next = [...codes];
    const existing = next.indexOf(code);
    if (existing >= 0) [next[existing], next[i]] = [next[i], next[existing]];
    else next[i] = code;
    setCodes(next.filter(Boolean));
  };

  const swapPair = () => {
    if (isYears) {
      setLeftYear(rightYear);
      setRightYear(leftYear);
      return;
    }
    if (chosenVillages.length < 2) return;
    setCodes([codes[1], codes[0], ...codes.slice(2)]);
  };

  const resetAll = () => {
    setSubdistrictCode(null);
    setBlockName(null);
    setLayer("total");
    setBasemap("streets");
    setSyncZoom(true);
    setLeftYear(availableYears[0] ?? 2024);
    setRightYear(availableYears[1] ?? 2025);
    if (selectedCode) {
      setSameVillageCode(selectedCode);
      const other = allVillages.find((v) => v.village_code !== selectedCode);
      setCodes(other ? [selectedCode, other.village_code] : [selectedCode]);
    }
  };

  const toggleSection = (key: keyof typeof openSections) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const openRightTab = (tab: "chart" | "matrix") => {
    setRightTab(tab);
    setRightOpen(true);
  };

  const sectorCompare = useMemo(() => {
    if (!left || !right) return [];
    const items = [
      { label: "Energy", a: num(left.energy_total_co2e_t_yr), b: num(right.energy_total_co2e_t_yr) },
      { label: "Transport", a: num(left.transport_co2e_t_yr), b: num(right.transport_co2e_t_yr) },
      { label: "Waste", a: num(left.waste_co2e_t_yr), b: num(right.waste_co2e_t_yr) },
      { label: "Livestock", a: num(left.livestock_co2e_t_yr), b: num(right.livestock_co2e_t_yr) },
    ];
    const peak = Math.max(...items.flatMap((x) => [x.a, x.b]), 0.01);
    return items.map((x) => ({
      ...x,
      pctA: Math.round((x.a / peak) * 100),
      pctB: Math.round((x.b / peak) * 100),
    }));
  }, [left, right]);

  const layoutTick = (leftOpen ? 1 : 0) + (rightOpen ? 2 : 0);

  return (
    <div className="scalgo-workbench">
      {/* Top Dark Forest-Green Workbench Bar */}
      <header className="scalgo-topbar">
        <div className="scalgo-topbar-left">
          <span className="scalgo-brand-dot" aria-hidden />
          <div className="scalgo-brand-text">
            <span className="scalgo-brand-title">Village Comparison Workbench</span>
            <span className="scalgo-brand-sub">
              {isYears
                ? (left && right ? `${left.village_name} · ${leftYear} vs ${rightYear}` : `Select a village · ${leftYear} vs ${rightYear}`)
                : (left && right ? `${left.village_name} vs ${right.village_name} (${year})` : `Select two villages to compare (${year})`)}
            </span>
          </div>
        </div>

        <div className="scalgo-topbar-tools" role="toolbar" aria-label="Comparison tools">
          <div className="scalgo-mode-switch" role="group" aria-label="Comparison mode">
            <button
              type="button"
              className={`scalgo-tool-btn ${!isYears ? "active" : ""}`}
              onClick={() => setCompareMode("villages")}
              title="Compare different villages side by side"
            >
              <MapPin size={15} />
              <span>By Villages</span>
            </button>
            <button
              type="button"
              className={`scalgo-tool-btn ${isYears ? "active" : ""}`}
              onClick={() => setCompareMode("years")}
              title="Compare the same village across two different years"
            >
              <CalendarRange size={15} />
              <span>Same Village · Years</span>
            </button>
          </div>

          <button
            type="button"
            className="scalgo-tool-btn"
            disabled={chosen.length < 2}
            onClick={swapPair}
            title={isYears ? "Swap Left and Right years" : "Swap Left and Right village maps"}
          >
            <ArrowLeftRight size={16} />
            <span>Swap</span>
          </button>

          <button
            type="button"
            className={`scalgo-tool-btn ${syncZoom ? "active" : ""}`}
            onClick={() => setSyncZoom((s) => !s)}
            title="Keep both maps at the same zoom scale"
          >
            <Link2 size={16} />
            <span>Sync Zoom</span>
          </button>

          <button
            type="button"
            className={`scalgo-tool-btn ${rightOpen && rightTab === "chart" ? "active" : ""}`}
            onClick={() => openRightTab("chart")}
            title="View Comparison Charts"
          >
            <BarChart3 size={16} />
            <span>Charts</span>
          </button>

          <button
            type="button"
            className={`scalgo-tool-btn ${rightOpen && rightTab === "matrix" ? "active" : ""}`}
            onClick={() => openRightTab("matrix")}
            title="View Comparative Data Matrix"
          >
            <Table2 size={16} />
            <span>Data Matrix</span>
          </button>
        </div>

        <div className="scalgo-topbar-right">
          <button
            type="button"
            className="scalgo-tool-btn"
            onClick={resetAll}
            title="Reset comparison settings"
          >
            <RotateCcw size={15} />
            <span>Reset</span>
          </button>
          <button
            type="button"
            className={`scalgo-tool-btn ${showHelp ? "active" : ""}`}
            onClick={() => setShowHelp((h) => !h)}
            title="Comparison guide"
          >
            <HelpCircle size={15} />
            <span>Help</span>
          </button>
        </div>
      </header>

      {showHelp && (
        <div className="scalgo-help-banner">
          <span>
            <b>Side-by-Side Comparison:</b> Switch between <b>By Villages</b> (compare 2–5 villages in {year}) and <b>Same Village · Years</b> (compare one village across two inventory years like 2024 vs 2025/2026) with synchronized maps, charts &amp; delta matrix.
          </span>
          <button type="button" onClick={() => setShowHelp(false)} aria-label="Dismiss help">
            <X size={14} />
          </button>
        </div>
      )}

      {/* 3-Pane Split Workspace */}
      <div className="scalgo-body">
        {/* LEFT PANEL: Location, Map Pair & Layer Controls */}
        <aside className={`scalgo-panel left ${leftOpen ? "open" : "collapsed"}`} aria-label="Comparison Controls">
          {leftOpen && (
            <div className="scalgo-panel-inner">
              <div className="scalgo-panel-title-bar">
                <span>Comparison Controls</span>
              </div>

              <div className="scalgo-panel-scroll">
                {/* Accordion 1: Area Filter */}
                <div className="scalgo-section">
                  <button
                    type="button"
                    className="scalgo-section-head"
                    onClick={() => toggleSection("location")}
                    aria-expanded={openSections.location}
                  >
                    {openSections.location ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    <span>Location Filter</span>
                  </button>
                  {openSections.location && (
                    <div className="scalgo-section-body">
                      <label className="scalgo-field">
                        <span>State</span>
                        <select value={stateCode ?? ""} onChange={(e) => setStateCode(e.target.value ? Number(e.target.value) : null)}>
                          <option value="" disabled>Select state…</option>
                          {states.map((s) => (
                            <option key={s.state_code} value={s.state_code}>{s.state_name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="scalgo-field">
                        <span>District</span>
                        <select
                          value={districtCode ?? ""}
                          disabled={!stateCode}
                          onChange={(e) => setDistrictCode(e.target.value ? Number(e.target.value) : null)}
                        >
                          <option value="" disabled>Select district…</option>
                          {districts.map((d) => (
                            <option key={d.district_code} value={d.district_code}>{d.district_name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="scalgo-field">
                        <span>Block / Urban unit</span>
                        {blocks.length > 0 ? (
                          <select
                            value={blockName ?? ""}
                            disabled={!districtCode}
                            onChange={(e) => setBlockName(e.target.value || null)}
                          >
                            <option value="">{blocks.length === 9 ? "All blocks (8 + Sadar)" : `All blocks (${blocks.length})`}</option>
                            {blocks.map((b) => (
                              <option key={b} value={b}>{b}</option>
                            ))}
                          </select>
                        ) : (
                          <select
                            value={subdistrictCode ?? ""}
                            disabled={!districtCode}
                            onChange={(e) => setSubdistrictCode(e.target.value ? Number(e.target.value) : null)}
                          >
                            <option value="">All sub-districts</option>
                            {subdistricts.map((s) => (
                              <option key={s.subdistrict_code} value={s.subdistrict_code}>{s.subdistrict_name}</option>
                            ))}
                          </select>
                        )}
                      </label>
                      {!isYears && (
                        <label className="scalgo-field">
                          <span>Inventory Year</span>
                          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
                            {availableYears.map((y) => (
                              <option key={y} value={y}>
                                {y}{y === 2026 ? " (Jan–Oct LPG)" : y === 2025 ? " (Complete)" : ""}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  )}
                </div>

                {/* Accordion 2: Left & Right Village Pickers (only in By Villages mode) */}
                {!isYears && (
                  <div className="scalgo-section">
                    <button
                      type="button"
                      className="scalgo-section-head"
                      onClick={() => toggleSection("villages")}
                      aria-expanded={openSections.villages}
                    >
                      {openSections.villages ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      <span>Left &amp; Right Villages</span>
                    </button>
                    {openSections.villages && (
                      <div className="scalgo-section-body">
                        <label className="scalgo-field">
                          <span>Left Map Village</span>
                          <select
                            value={left?.village_code ?? ""}
                            onChange={(e) => e.target.value && setSlot(0, e.target.value)}
                          >
                            <option value="" disabled>Choose left village…</option>
                            {pool.map((v) => (
                              <option key={v.village_code} value={v.village_code}>
                                {villageLabel(v, showCodes)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="scalgo-field">
                          <span>Right Map Village</span>
                          <select
                            value={right?.village_code ?? ""}
                            onChange={(e) => e.target.value && setSlot(1, e.target.value)}
                          >
                            <option value="" disabled>Choose right village…</option>
                            {pool.map((v) => (
                              <option key={v.village_code} value={v.village_code}>
                                {villageLabel(v, showCodes)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <button
                          type="button"
                          className="scalgo-action-btn"
                          disabled={chosen.length < 2}
                          onClick={swapPair}
                        >
                          <ArrowLeftRight size={13} />
                          <span>Swap Left &amp; Right</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Accordion 3: Multi-Village Matrix List (2-5) */}
                {!isYears && (
                  <div className="scalgo-section">
                    <button
                      type="button"
                      className="scalgo-section-head"
                      onClick={() => toggleSection("multi")}
                      aria-expanded={openSections.multi}
                    >
                      {openSections.multi ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      <span>Multi-Village ({chosen.length}/{MAX_VILLAGES})</span>
                    </button>
                    {openSections.multi && (
                      <div className="scalgo-section-body">
                        <div className="scalgo-compare-combo">
                          <VillageCombobox
                            villages={available}
                            value={null}
                            onChange={(code) => setCodes([...codes, code])}
                            label={`Add village (${codes.length} of ${MAX_VILLAGES})`}
                            placeholder={codes.length >= MAX_VILLAGES ? "Max 5 selected" : "Search to add…"}
                            showCodes={showCodes}
                            clearOnSelect
                            disabled={codes.length >= MAX_VILLAGES}
                          />
                        </div>
                        <div className="scalgo-chip-list">
                          {chosen.map((v, i) => (
                            <span key={v.village_code} className="chip">
                              <span>{i === 0 ? "L: " : i === 1 ? "R: " : ""}{v.village_name}</span>
                              <button
                                type="button"
                                onClick={() => setCodes(codes.filter((c) => c !== v.village_code))}
                                aria-label={`Remove ${v.village_name}`}
                              >
                                <X size={13} />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="scalgo-panel-foot">
                <span>
                  {isYears
                    ? `${left?.village_name ?? "Village"}: ${leftYear} vs ${rightYear}`
                    : `${chosen.length} villages in comparison`}
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            className="scalgo-collapse-btn right"
            onClick={() => setLeftOpen((o) => !o)}
            aria-label={leftOpen ? "Collapse left panel" : "Expand left panel"}
            title={leftOpen ? "Hide Controls" : "Show Controls"}
          >
            {leftOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
          </button>
        </aside>

        {/* CENTER STAGE: On-Map Controls + Two Separate Maps Side-by-Side */}
        <main className="scalgo-compare-stage">
          <div className="scalgo-map-quickbar" aria-label="On-map comparison controls">
            {isYears ? (
              <>
                <label className="scalgo-quickbar-field">
                  <span>Village</span>
                  <select
                    value={targetCode}
                    onChange={(e) => e.target.value && setSameVillageCode(e.target.value)}
                  >
                    <option value="" disabled>Choose village…</option>
                    {pool.map((v) => (
                      <option key={v.village_code} value={v.village_code}>
                        {villageLabel(v, showCodes)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="scalgo-quickbar-field">
                  <span>Left Year</span>
                  <select value={leftYear} onChange={(e) => setLeftYear(Number(e.target.value))}>
                    {availableYears.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </label>
                <label className="scalgo-quickbar-field">
                  <span>Right Year</span>
                  <select value={rightYear} onChange={(e) => setRightYear(Number(e.target.value))}>
                    {availableYears.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </label>
              </>
            ) : (
              <span className="scalgo-quickbar-note">Comparing 2 villages ({year})</span>
            )}

            <label className="scalgo-quickbar-field">
              <span>Map Layer</span>
              <select value={layer} onChange={(e) => setLayer(e.target.value as SwipeLayer)}>
                {LAYERS.map((l) => (
                  <option key={l.key} value={l.key}>{l.label}</option>
                ))}
              </select>
            </label>

            <div className="scalgo-quickbar-bm" role="group" aria-label="Base map">
              <button
                type="button"
                className={basemap === "streets" ? "active" : ""}
                onClick={() => setBasemap("streets")}
              >
                Streets
              </button>
              <button
                type="button"
                className={basemap === "satellite" ? "active" : ""}
                onClick={() => setBasemap("satellite")}
              >
                Satellite
              </button>
            </div>
          </div>

          {left && right ? (
            <>
              <div className="scalgo-dual-maps-wrap">
                <DualMaps
                  left={left}
                  right={right}
                  layer={layer}
                  basemap={basemap}
                  syncZoom={syncZoom}
                  layoutTick={layoutTick}
                  leftLabel={isYears ? String(leftYear) : "Left Map"}
                  rightLabel={isYears ? String(rightYear) : "Right Map"}
                  years={isYears ? availableYears : undefined}
                  leftYear={isYears ? leftYear : undefined}
                  rightYear={isYears ? rightYear : undefined}
                  onLeftYearChange={isYears ? setLeftYear : undefined}
                  onRightYearChange={isYears ? setRightYear : undefined}
                />
              </div>
              {(layer === "landcover" || legend.length > 0) && (
                <div className="scalgo-compare-legend">
                  {layer === "landcover"
                    ? LANDCOVER_LEGEND.map(([label, color]) => (
                        <span key={label}><i style={{ background: color }} />{label}</span>
                      ))
                    : legend.map((l) => (
                        <span key={l.label}><i style={{ background: l.color }} />{l.label.replace("&lt;", "<").replace("&gt;", ">")}</span>
                      ))}
                </div>
              )}
            </>
          ) : (
            <div className="scalgo-empty-inspector">
              <p>Select at least two villages in the Left Panel to display the Left and Right village maps side by side.</p>
            </div>
          )}
        </main>

        {/* RIGHT PANEL: Charts & Comparative Data Matrix */}
        <aside className={`scalgo-panel right scalgo-compare-right ${rightOpen ? "open" : "collapsed"}`} aria-label="Comparison Analytics">
          <button
            type="button"
            className="scalgo-collapse-btn left"
            onClick={() => setRightOpen((o) => !o)}
            aria-label={rightOpen ? "Collapse right panel" : "Expand right panel"}
            title={rightOpen ? "Hide Analytics" : "Show Analytics"}
          >
            {rightOpen ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>

          {rightOpen && (
            <div className="scalgo-panel-inner">
              <div className="scalgo-panel-tabs">
                <button
                  type="button"
                  className={`scalgo-tab ${rightTab === "chart" ? "active" : ""}`}
                  onClick={() => setRightTab("chart")}
                >
                  Charts
                </button>
                <button
                  type="button"
                  className={`scalgo-tab ${rightTab === "matrix" ? "active" : ""}`}
                  onClick={() => setRightTab("matrix")}
                >
                  Data Matrix ({chosen.length})
                </button>
              </div>

              {chosen.length >= 2 ? (
                rightTab === "chart" ? (
                  <div className="scalgo-inspector-scroll">
                    {left && right && (
                      <div className="scalgo-inspector-card">
                        <h4>
                          {isYears
                            ? `${left.village_name} (${leftYear} vs ${rightYear})`
                            : `${left.village_name} vs ${right.village_name}`}
                        </h4>
                        <div className="scalgo-kpi-grid">
                          <div className="scalgo-kpi-tile">
                            <span>{isYears ? `${leftYear} Total` : left.village_name}</span>
                            <b>{fmt(left.total_co2e_t_yr, 1)} t/yr</b>
                          </div>
                          <div className="scalgo-kpi-tile">
                            <span>{isYears ? `${rightYear} Total` : right.village_name}</span>
                            <b>{fmt(right.total_co2e_t_yr, 1)} t/yr</b>
                          </div>
                          <div className="scalgo-kpi-tile">
                            <span>Per Capita ({isYears ? leftYear : "Left"})</span>
                            <b>{fmt(left.per_capita_co2e_kg_yr, 0)} kg</b>
                          </div>
                          <div className="scalgo-kpi-tile">
                            <span>Per Capita ({isYears ? rightYear : "Right"})</span>
                            <b>{fmt(right.per_capita_co2e_kg_yr, 0)} kg</b>
                          </div>
                        </div>
                        {isYears && (
                          <div style={{ marginTop: 8, fontSize: 12, color: "#0f172a", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 6, padding: "5px 8px" }}>
                            {(() => {
                              const diff = num(right.total_co2e_t_yr) - num(left.total_co2e_t_yr);
                              const pct = num(left.total_co2e_t_yr) ? (diff / num(left.total_co2e_t_yr)) * 100 : 0;
                              const sign = diff > 0 ? "+" : "";
                              return (
                                <>
                                  <b>{rightYear} vs {leftYear} Change:</b>{" "}
                                  <span style={{ color: diff > 0 ? "#c62828" : "#2e7d32", fontWeight: 700 }}>
                                    {sign}{fmt(diff, 1)} t CO₂e/yr ({sign}{fmt(pct, 1)}%)
                                  </span>
                                </>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="scalgo-inspector-card">
                      <h4>{isYears ? "Annual Trajectory (t CO₂e/yr)" : "Total Carbon Footprint (t CO₂e/yr)"}</h4>
                      <SimpleBarChart
                        data={
                          isYears && targetDetails?.yearly_history?.length
                            ? targetDetails.yearly_history.map((h) => ({ village: String(h.year), total: h.total_co2e_t_yr }))
                            : chosen.map((v, idx) => ({
                                village: isYears ? String(idx === 0 ? leftYear : rightYear) : v.village_name,
                                total: v.total_co2e_t_yr,
                              }))
                        }
                        category="village"
                        series={[{ key: "total", name: "t CO₂e/yr" }]}
                        rowColors={QUALITATIVE}
                        height={240}
                      />
                    </div>

                    {left && right && (
                      <div className="scalgo-inspector-card">
                        <h4>{isYears ? `Sectoral Comparison (${leftYear} vs ${rightYear})` : "Sectoral Comparison (Left vs Right)"}</h4>
                        <div className="scalgo-sector-bars">
                          {sectorCompare.map((s) => (
                            <div key={s.label} className="scalgo-sector-row">
                              <div className="scalgo-sector-labels">
                                <span><b>{s.label}</b></span>
                                <span>{fmt(s.a, 1)} t vs {fmt(s.b, 1)} t</span>
                              </div>
                              <div className="scalgo-sector-track">
                                <div className="scalgo-sector-fill" style={{ width: `${s.pctA}%`, background: "#1b5e20" }} />
                              </div>
                              <div className="scalgo-sector-track" style={{ marginTop: 3 }}>
                                <div className="scalgo-sector-fill" style={{ width: `${s.pctB}%`, background: "#0284c7" }} />
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="scalgo-dual-legend-inline">
                          <span><i style={{ background: "#1b5e20" }} />{isYears ? `${leftYear}` : left.village_name}</span>
                          <span><i style={{ background: "#0284c7" }} />{isYears ? `${rightYear}` : right.village_name}</span>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="scalgo-rank-table-wrap">
                    <table className="scalgo-rank-table scalgo-matrix-table">
                      <thead>
                        <tr>
                          <th>Metric</th>
                          {chosen.map((v, idx) => (
                            <th key={`${v.village_code}-${idx}`} className="num">
                              {isYears ? String(idx === 0 ? leftYear : rightYear) : v.village_name}
                            </th>
                          ))}
                          {isYears && left && right && <th className="num">Δ Change</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {MATRIX.map((m) => (
                          <tr key={m.key} className="scalgo-rank-row">
                            <td>
                              <span className="th-inner">
                                <b>{m.label}</b>
                                {m.infoSlug && <InfoTag slug={m.infoSlug} compact />}
                              </span>
                            </td>
                            {chosen.map((v, idx) => (
                              <td key={`${v.village_code}-${idx}`} className="num">
                                {m.decimals !== undefined ? fmtOpt(v[m.key] as number | null, m.decimals) : String(v[m.key] ?? "No data")}
                              </td>
                            ))}
                            {isYears && left && right && (
                              <td className="num">
                                {(() => {
                                  if (m.decimals === undefined) return "—";
                                  const a = left[m.key] as number | null;
                                  const b = right[m.key] as number | null;
                                  if (a === null || a === undefined || b === null || b === undefined) return "—";
                                  const d = b - a;
                                  const sign = d > 0 ? "+" : "";
                                  return (
                                    <span style={{ color: d > 0 ? "#c62828" : d < 0 ? "#2e7d32" : "#64748b", fontWeight: 700 }}>
                                      {sign}{fmt(d, m.decimals)}
                                    </span>
                                  );
                                })()}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                <div className="scalgo-empty-inspector">
                  <p>Select at least 2 villages to view the comparison chart and comparative matrix.</p>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
