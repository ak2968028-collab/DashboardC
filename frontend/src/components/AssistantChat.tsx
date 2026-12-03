"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import type { FeatureCollection } from "geojson";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight, BarChart3, BookOpen, Bot, Check, Copy, Download, ExternalLink, FileText,
  Layers, Loader2, Map as MapIcon, Maximize2, Minimize2, Paperclip, PenLine, RotateCcw,
  Send, Sparkles, Square, Trash2, User, Wrench, X,
} from "lucide-react";
import { DonutChart, SimpleBarChart } from "@/components/charts";
import { CarbonLoader, DataTable } from "@/components/ui";
import { errorText } from "@/lib/api";
import {
  AREA_FILE_TYPES, askAssistant, uploadArea, useModelStatus,
  type AreaInfo, type ChatTurn, type MapVisual, type TableVisual, type Visual,
} from "@/lib/chat";
import { fmt } from "@/lib/format";

// Leaflet needs the browser window, so the map is client-only.
const AssistantMap = dynamic(() => import("@/components/AssistantMap"), {
  ssr: false,
  loading: () => <CarbonLoader compact label="Loading map…" />,
});

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  visuals: Visual[];
  tools: { name: string; args: Record<string, unknown> }[];
  sources: { title: string; source: string }[];
  status?: string;
  error?: string;
  pending?: boolean;
}

type PromptCategory = "villages" | "maps" | "methods" | "reports";
const PROMPT_GROUPS: { key: PromptCategory; label: string; prompts: { title: string; q: string }[] }[] = [
  {
    key: "villages",
    label: "Villages",
    prompts: [
      { title: "Top 10 emitters", q: "Which 10 villages have the highest total emissions?" },
      { title: "District overview", q: "Give me an overview of Varanasi district emissions" },
      { title: "Compare 2 villages", q: "Compare emissions of Chakadhiya and Dhanejpattee" },
      { title: "2024 vs 2025 vs 2026", q: "How do district emissions change from 2024 to 2026?" },
    ],
  },
  {
    key: "maps",
    label: "Maps & GIS",
    prompts: [
      { title: "Livestock raster", q: "Show the livestock emission raster" },
      { title: "Pindra per-capita", q: "Map per capita emissions in Pindra block" },
      { title: "Firewood hotspots", q: "Map firewood emissions across Varanasi villages" },
      { title: "Built-up & LULC", q: "Show land use built-up & LULC layer details" },
    ],
  },
  {
    key: "methods",
    label: "Methodology",
    prompts: [
      { title: "Livestock formula", q: "How are cattle, buffalo, goat, and sheep emissions calculated?" },
      { title: "2026 LPG (10 mo)", q: "Why does 2026 LPG cover 10 months instead of 12?" },
      { title: "Grid electricity EF", q: "What emission factors are used for electricity and CEA baseline?" },
      { title: "Data provenance", q: "What original datasets and PDF methodologies back this dashboard?" },
    ],
  },
  {
    key: "reports",
    label: "Reports",
    prompts: [
      { title: "District PDF map", q: "Make a PDF report of the district with a thematic map of per capita emissions" },
      { title: "Block ranking table", q: "Rank all Varanasi blocks by total CO2e emissions" },
      { title: "Clean tech impact", q: "What mitigation options cut village emissions fastest?" },
      { title: "Research citations", q: "Which research papers in the library support biochar and clean cooking?" },
    ],
  },
];

const FOLLOWUPS_DEFAULT = [
  "Show this on map",
  "Break down by sector",
  "Compare top 5 blocks",
  "Cite methodology PDF",
];

const FOLLOWUPS_AREA = [
  "Total emissions inside my area",
  "Thematic map of livestock for my area",
  "Clip population raster to my area",
];

let nextId = 1;

/** Generated image (map / chart PNG) or video (MP4, or animated GIF) with open and download links. */
function MediaView({ v }: { v: Extract<Visual, { kind: "media" }> }) {
  const file = v.url.split("/").pop() ?? "file";
  const links = (url: string, label: string) => (
    <span className="chat-media-links">
      <a href={url} target="_blank" rel="noreferrer"><ExternalLink size={12} /> Open</a>
      <a href={url} download={url.split("/").pop()}><Download size={12} /> {label}</a>
    </span>
  );
  if (v.media === "file") {
    return (
      <div className="chat-media file">
        <div className="chat-media-row">
          <FileText size={22} className="chat-media-icon" />
          <span className="chat-media-name"><b>{v.title}</b></span>
          {links(v.url, file.endsWith(".pdf") ? "PDF" : "Download")}
        </div>
      </div>
    );
  }
  if (v.media === "video") {
    return (
      <div className="chat-media">
        <div className="chat-visual-title">🎬 {v.title}</div>
        {v.mp4
          ? <video src={v.mp4} controls loop muted playsInline />
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={v.url} alt={v.title} />}
        <div className="chat-media-row">
          {v.mp4 && links(v.mp4, "MP4")}
          {v.gif && links(v.gif, "GIF")}
        </div>
        {!!v.frames?.length && (
          <div className="chat-media-frames">
            Frames as PNG:{" "}
            {v.frames.map((f) => (
              <a key={f.url} href={f.url} target="_blank" rel="noreferrer" download={f.url.split("/").pop()}>
                {f.title.split(" emissions")[0]}
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="chat-media image">
      <a href={v.url} target="_blank" rel="noreferrer" title="Open full size">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={v.url} alt={v.title} loading="lazy" />
      </a>
      <div className="chat-media-row"><span className="chat-media-name">🖼 {v.title.replace(/^Image: /, "")}</span>{links(v.url, file.endsWith(".png") ? "PNG" : "Download")}</div>
    </div>
  );
}

function VisualView({ v, onMap, active }: { v: Visual; onMap: (m: MapVisual) => void; active: boolean }) {
  if (v.kind === "media") return <MediaView v={v} />;
  if (v.kind === "map") {
    return (
      <button type="button" className={`btn chat-map-chip ${active ? "on" : ""}`} onClick={() => onMap(v)}>
        {v.raster ? <Layers size={14} /> : <MapIcon size={14} />} {active ? "On the map: " : "Show on map: "}{v.title}
      </button>
    );
  }
  if (v.kind === "chart") {
    return (
      <div className="chat-visual">
        <div className="chat-visual-title">{v.title}</div>
        {v.chart === "donut"
          ? <DonutChart data={v.data.map((d) => ({ name: String(d.name), value: Number(d.value) }))} height={260} />
          : <SimpleBarChart data={v.data} category={v.category ?? "name"} series={v.series ?? [{ key: "value", name: "Value" }]}
              horizontal={v.horizontal} height={Math.max(220, (v.horizontal ? 28 : 0) * v.data.length + 60)} showValues={v.data.length <= 12} />}
      </div>
    );
  }
  return (
    <details className="chat-visual">
      <summary className="chat-visual-title">{v.title} ({v.rows.length} rows)</summary>
      <DataTable<TableVisual["rows"][number]> rows={v.rows} rowKey={(r) => JSON.stringify(r)}
        columns={v.columns.map((c) => ({
          key: c.key, label: c.label, numeric: c.numeric,
          render: (r) => (typeof r[c.key] === "number" ? fmt(r[c.key] as number, Number.isInteger(r[c.key]) ? 0 : 2) : String(r[c.key] ?? "")),
        }))} />
    </details>
  );
}

interface AssistantChatProps {
  variant?: "page" | "popup";
  expanded?: boolean;
  onToggleExpand?: () => void;
  onClose?: () => void;
}

export function AssistantChat({ variant = "page", expanded = false, onToggleExpand, onClose }: AssistantChatProps) {
  const isPopup = variant === "popup";
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [mapVisual, setMapVisual] = useState<MapVisual | null>(null);
  const [showPopupMap, setShowPopupMap] = useState(false);
  // Vector area the user attached (GeoJSON, KML/KMZ, zipped shapefile, GeoPackage); sent with every question.
  const [area, setArea] = useState<AreaInfo | null>(null);
  // The area came from shapes drawn on the map (not a file): removing it also clears the drawing.
  const [areaFromDrawing, setAreaFromDrawing] = useState(false);
  const [clearDrawKey, setClearDrawKey] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [promptTab, setPromptTab] = useState<PromptCategory>("villages");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { data: status } = useModelStatus();

  function copyAnswer(id: number, text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    }).catch(() => {});
  }

  function retryLast(msgId: number) {
    const idx = messages.findIndex((m) => m.id === msgId);
    const prevUser = [...messages.slice(0, idx)].reverse().find((m) => m.role === "user");
    if (prevUser) send(prevUser.text);
  }

  // /assistant?q=... asks a question straight away (links from other pages).
  const askedFromUrl = useRef(false);
  useEffect(() => {
    if (isPopup || askedFromUrl.current) return;
    askedFromUrl.current = true;
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) send(q);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPopup]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const update = (id: number, fn: (m: Message) => Message) => setMessages((ms) => ms.map((m) => (m.id === id ? fn(m) : m)));

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const history: ChatTurn[] = messages.filter((m) => m.text).map((m) => ({ role: m.role, content: m.text }));
    const userMsg: Message = { id: nextId++, role: "user", text: question, visuals: [], tools: [], sources: [] };
    const botId = nextId++;
    setMessages((ms) => [...ms, userMsg, { id: botId, role: "assistant", text: "", visuals: [], tools: [], sources: [], pending: true, status: "Connecting…" }]);
    setInput("");
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      await askAssistant(question, history, area?.id ?? null, (e) => {
        switch (e.type) {
          case "status": update(botId, (m) => ({ ...m, status: e.text })); break;
          case "token": update(botId, (m) => ({ ...m, text: m.text + e.text })); break;
          case "reset": update(botId, (m) => ({ ...m, text: "" })); break;
          case "tool": update(botId, (m) => ({ ...m, tools: [...m.tools, { name: e.name, args: e.args }] })); break;
          case "sources": update(botId, (m) => ({ ...m, sources: e.sources })); break;
          case "visual":
            update(botId, (m) => ({ ...m, visuals: [...m.visuals, e.visual] }));
            if (e.visual.kind === "map") {
              setMapVisual(e.visual);
              if (isPopup) setShowPopupMap(true);
            }
            break;
          case "error": update(botId, (m) => ({ ...m, error: e.text })); break;
          case "done": update(botId, (m) => ({ ...m, pending: false, status: undefined })); break;
        }
      }, ctrl.signal);
    } catch (err) {
      if (!ctrl.signal.aborted) update(botId, (m) => ({ ...m, error: errorText(err) }));
    } finally {
      update(botId, (m) => ({ ...m, pending: false, status: undefined }));
      setBusy(false);
      abortRef.current = null;
    }
  }

  function removeArea() {
    if (areaFromDrawing) setClearDrawKey((k) => k + 1);
    setArea(null);
    setAreaFromDrawing(false);
  }

  /** Shapes drawn on the map become the area (sent like an uploaded GeoJSON file). */
  async function onDraw(fc: FeatureCollection | null) {
    if (!fc) {
      if (areaFromDrawing) {
        setArea(null);
        setAreaFromDrawing(false);
      }
      return;
    }
    setUploading(true);
    try {
      const a = await uploadArea(new File([JSON.stringify(fc)], "drawn_area.geojson", { type: "application/geo+json" }));
      setArea({ ...a, name: "Drawn area" });
      setAreaFromDrawing(true);
    } catch (err) {
      setMessages((ms) => [...ms, {
        id: nextId++, role: "assistant", text: "", visuals: [], tools: [], sources: [],
        error: `Could not use the drawing: ${errorText(err)}`,
      }]);
    } finally {
      setUploading(false);
    }
  }

  async function attach(file: File) {
    setUploading(true);
    try {
      const a = await uploadArea(file);
      if (areaFromDrawing) setClearDrawKey((k) => k + 1);
      setAreaFromDrawing(false);
      setArea(a);
      // Show the outline right away.
      setMapVisual({
        kind: "map", title: `Uploaded area: ${a.name}`, metric: { key: "", label: "", unit: "", ramp: "reds" },
        values: {}, names: {}, highlight: [], focus: [], raster: null, area: a.outline,
      });
      if (isPopup) setShowPopupMap(true);
      setMessages((ms) => [...ms, {
        id: nextId++, role: "assistant", visuals: [], tools: [], sources: [],
        text: `Area “${a.name}” attached: ${fmt(a.area_ha)} ha, ${a.features} feature${a.features === 1 ? "" : "s"}`
          + `${a.buffered_m ? ` (points/lines buffered by ${a.buffered_m} m)` : ""}. Ask about it, for example “total emissions `
          + `inside my area”, “thematic map of livestock emissions for my area” or “clip the population raster to my area”.`,
      }]);
    } catch (err) {
      setMessages((ms) => [...ms, {
        id: nextId++, role: "assistant", text: "", visuals: [], tools: [], sources: [],
        error: `Could not use ${file.name}: ${errorText(err)}`,
      }]);
    } finally {
      setUploading(false);
    }
  }

  const openMapVisual = (v: MapVisual) => {
    setMapVisual(v);
    if (isPopup) setShowPopupMap(true);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  const offline = status && (!status.online || status.model_available === false);
  const activeGroup = PROMPT_GROUPS.find((g) => g.key === promptTab) ?? PROMPT_GROUPS[0];
  const quickChips = area ? FOLLOWUPS_AREA : FOLLOWUPS_DEFAULT;
  const mapKey = mapVisual ? `${mapVisual.title}|${mapVisual.raster?.layer ?? ""}|${mapVisual.highlight.join(",")}` : "none";

  const chatPanel = (
    <section className={`chat-panel ${isPopup ? "is-popup" : ""}`}>
      <header className="chat-head">
        <span className="chat-head-bot"><Bot size={16} /></span>
        <div className="chat-head-title">
          <b>{isPopup ? "Carbon AI Assistant" : "Ask about villages, emissions & map layers"}</b>
          <small className={`chat-model ${offline ? "off" : status ? "on" : ""}`}>
            {!status ? "Checking…" : !status.online ? `Offline (${status.url})`
              : status.model_available === false ? `${status.model} missing` : status.model}
          </small>
        </div>
        <div className="chat-head-actions">
          {isPopup && !expanded && (
            <button
              type="button"
              className={`chat-head-btn ${showPopupMap ? "active" : ""}`}
              onClick={() => setShowPopupMap((v) => !v)}
              title={showPopupMap ? "Hide map panel" : "Show interactive map"}
            >
              <MapIcon size={15} />
            </button>
          )}
          {isPopup && (
            <Link href="/assistant" className="chat-head-btn" title="Open full AI workbench" onClick={onClose}>
              <ArrowUpRight size={15} />
            </Link>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              className="chat-head-btn"
              onClick={() => { setMessages([]); setMapVisual(null); }}
              disabled={busy}
              title="Clear conversation"
            >
              <Trash2 size={15} />
            </button>
          )}
          {isPopup && onToggleExpand && (
            <button
              type="button"
              className="chat-head-btn"
              onClick={onToggleExpand}
              title={expanded ? "Compact box" : "Expand assistant"}
            >
              {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          )}
          {isPopup && onClose && (
            <button type="button" className="chat-head-btn" onClick={onClose} title="Minimize">
              <X size={15} />
            </button>
          )}
        </div>
      </header>

      {isPopup && !expanded && showPopupMap && (
        <div className="assistant-popup-inline-map">
          <AssistantMap visual={mapVisual} onDraw={onDraw} clearDrawKey={clearDrawKey} visualKey={mapKey} />
        </div>
      )}

      <div className="chat-list" ref={listRef}>
        {messages.length === 0 && (
          <div className="chat-empty">
            <div className="chat-welcome-hero">
              <Sparkles size={14} />
              <span>AI Carbon Assistant · 2024–2026 Data &amp; PDFs</span>
            </div>
            <div className="chat-topic-tabs" role="tablist" aria-label="Prompt categories">
              {PROMPT_GROUPS.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  role="tab"
                  aria-selected={promptTab === g.key}
                  className={`chat-topic-tab ${promptTab === g.key ? "active" : ""}`}
                  onClick={() => setPromptTab(g.key)}
                >
                  {g.key === "villages" && <BarChart3 size={12} />}
                  {g.key === "maps" && <MapIcon size={12} />}
                  {g.key === "methods" && <BookOpen size={12} />}
                  {g.key === "reports" && <FileText size={12} />}
                  <span>{g.label}</span>
                </button>
              ))}
            </div>
            <div className="chat-prompt-grid">
              {activeGroup.prompts.map((p) => (
                <button key={p.q} type="button" className="chat-prompt-card" onClick={() => send(p.q)} disabled={busy}>
                  <b>{p.title}</b>
                  <small>{p.q}</small>
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`chat-msg ${m.role}`}>
            <div className="chat-avatar">{m.role === "user" ? <User size={14} /> : <Bot size={14} />}</div>
            <div className="chat-bubble">
              {m.tools.length > 0 && (
                <div className="chat-tools">
                  {m.tools.map((t, i) => (
                    <span key={i} title={JSON.stringify(t.args)}><Wrench size={10} /> {t.name.replace(/_/g, " ")}</span>
                  ))}
                </div>
              )}
              {m.text && <div className="chat-text">{m.text}</div>}
              {m.pending && !m.text && <div className="chat-status"><span className="chat-dots" /> {m.status}</div>}
              {m.visuals.map((v, i) => (
                <VisualView key={i} v={v} onMap={openMapVisual} active={v === mapVisual} />
              ))}
              {m.role === "assistant" && !m.pending && (m.text || m.sources.length > 0 || m.error) && (
                <div className="chat-msg-foot">
                  {m.sources.length > 0 && (
                    <div className="chat-sources">
                      {m.sources.slice(0, 3).map((s) => (
                        <span key={s.title} className="chat-src-pill" title={s.source}>{s.title}</span>
                      ))}
                    </div>
                  )}
                  <div className="chat-msg-actions">
                    {m.text && (
                      <button type="button" className="chat-mini-act" onClick={() => copyAnswer(m.id, m.text)} title="Copy answer">
                        {copiedId === m.id ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
                      </button>
                    )}
                    {m.error && (
                      <button type="button" className="chat-mini-act" onClick={() => retryLast(m.id)} title="Retry question">
                        <RotateCcw size={11} /> Retry
                      </button>
                    )}
                  </div>
                </div>
              )}
              {m.error && <div className="alert error">{m.error}</div>}
            </div>
          </div>
        ))}
      </div>

      {messages.length > 0 && !busy && (
        <div className="chat-followup-bar" aria-label="Suggested follow-ups">
          {quickChips.map((chip) => (
            <button key={chip} type="button" className="chat-followup-chip" onClick={() => send(chip)}>
              {chip}
            </button>
          ))}
        </div>
      )}

      {area && (
        <div className="chat-area-chip">
          {areaFromDrawing ? <PenLine size={12} /> : <Paperclip size={12} />}
          <span>
            <b>{area.name}</b> · {fmt(area.area_ha)} ha ({area.features})
            {area.buffered_m ? ` · +${area.buffered_m}m` : ""}
          </span>
          <button type="button" onClick={removeArea} title="Remove the area" disabled={busy}><X size={12} /></button>
        </div>
      )}
      <form className="chat-input" onSubmit={onSubmit}>
        <input ref={fileRef} type="file" accept={AREA_FILE_TYPES} hidden onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) attach(f);
        }} />
        <button type="button" className="btn chat-attach" onClick={() => fileRef.current?.click()} disabled={busy || uploading}
          title="Attach boundary file (GeoJSON, KML/KMZ, ZIP shapefile, GeoPackage)">
          {uploading ? <Loader2 size={15} className="spin" /> : <Paperclip size={15} />}
        </button>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          placeholder={area ? `Ask about ${area.name}…` : "Ask about villages, sectors, maps or PDFs…"}
          rows={1}
          maxLength={2000}
        />
        {busy ? (
          <button type="button" className="btn chat-send-btn" onClick={() => abortRef.current?.abort()} title="Stop"><Square size={15} /></button>
        ) : (
          <button type="submit" className="btn primary chat-send-btn" disabled={!input.trim()} title="Send"><Send size={15} /></button>
        )}
      </form>
    </section>
  );

  if (!isPopup || expanded) {
    return (
      <div className={isPopup ? "assistant-layout assistant-popup-expanded-layout" : "assistant-layout"}>
        {chatPanel}
        <AssistantMap visual={mapVisual} onDraw={onDraw} clearDrawKey={clearDrawKey} visualKey={mapKey} />
      </div>
    );
  }

  return chatPanel;
}
