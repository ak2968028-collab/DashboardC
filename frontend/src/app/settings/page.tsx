"use client";

import { useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { Alert, Card, DataTable, InfoTag, PageTitle, type Column } from "@/components/ui";
import { errorText, refreshAll, sendApi, useEmissionFactors, useMethodologies } from "@/lib/api";
import { METHODOLOGIES, type MethodologyInfo } from "@/lib/methodologies";
import type { EmissionFactor } from "@/lib/types";

const FACTOR_SLUGS: Record<string, string> = {
  "Liquefied Petroleum Gas (LPG)": "lpg",
  "Biomass Firewood Burning": "firewood",
  "Grid Electricity (Project Assumption)": "electricity",
  "Grid Electricity (CEA v20 Reference)": "electricity",
  "Grid Electricity (UP/NEWNE Grid)": "electricity",
  "Motorbike Petrol / Gasoline": "transport",
  "Rural Solid Waste Disposal": "solid_waste",
  "Cattle (all)": "cattle_buffalo",
  "Dairy Cattle / Cows": "cattle_buffalo",
  "Buffalo (Indian Riverine/Swamp)": "cattle_buffalo",
  "Goats (Caprine)": "goats",
  "Sheep (Ovine)": "sheep",
};

export default function SettingsPage() {
  const { data: factors = [] } = useEmissionFactors();
  const { data: apiMethods } = useMethodologies();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const methodologies = apiMethods && apiMethods.length ? apiMethods : METHODOLOGIES;

  async function recalculate() {
    setBusy(true);
    setMessage(null);
    try {
      const { villages_recalculated } = await sendApi<{ villages_recalculated: number }>("POST", "/api/emissions/recompute");
      await refreshAll();
      setMessage({ kind: "success", text: `Recalculated multi-year emissions across ${villages_recalculated} village-year rows!` });
    } catch (err) {
      setMessage({ kind: "error", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  const factorCols: Column<EmissionFactor>[] = [
    {
      key: "activity",
      label: "Activity / Fuel",
      render: (f) => (
        <span className="th-inner">
          <span>{f.activity}</span>
          <InfoTag slug={FACTOR_SLUGS[f.activity] ?? "carbon_inventory"} compact />
        </span>
      ),
    },
    { key: "unit", label: "Unit" },
    { key: "factor", label: "Factor", numeric: true },
    { key: "factor_unit", label: "Emission Factor Unit" },
    { key: "standard", label: "Standard", infoSlug: "carbon_inventory" },
  ];

  const methodCols: Column<MethodologyInfo>[] = [
    { key: "domain", label: "Domain" },
    {
      key: "title",
      label: "Dataset Methodology",
      render: (m) => (
        <span className="th-inner">
          <b>{m.title}</b>
          <InfoTag slug={m.slug} compact />
        </span>
      ),
    },
    { key: "status_badge", label: "Data Classification" },
    { key: "coverage", label: "Coverage" },
    {
      key: "pdf_url",
      label: "Source PDF",
      render: (m) => (
        <a href={m.pdf_url} target="_blank" rel="noreferrer" className="btn" style={{ padding: "4px 10px", fontSize: 12 }}>
          <ExternalLink size={13} /> PDF
        </a>
      ),
    },
  ];

  return (
    <>
      <PageTitle infoSlug="carbon_inventory">Carbon Emission Factors &amp; Dataset Methodologies</PageTitle>
      <p>Inspect active greenhouse gas emission factors (including Buffalo at 1,596 kg CO₂e/hd/yr &amp; CEA electricity baseline) and the 13 domain methodology PDFs.</p>
      <Card title="Active IPCC 2006 / CEA Emission Factors" infoSlug="carbon_inventory">
        <DataTable<EmissionFactor>
          rows={factors}
          rowKey={(f) => f.activity}
          columns={factorCols}
        />
        {user?.role === "admin" && (
          <div style={{ margin: "14px 0 0" }}>
            <button className="btn primary" onClick={recalculate} disabled={busy}>
              <RefreshCw size={16} /> {busy ? "Re-calculating emissions across all years…" : "Recalculate All Multi-Year District Emissions"}
            </button>
          </div>
        )}
        {message && <Alert kind={message.kind}>{message.text}</Alert>}
      </Card>
      <div style={{ marginTop: 16 }}>
        <Card title="13 Domain Methodology PDFs (Interactive Documentation)" infoSlug="carbon_inventory">
          <DataTable<MethodologyInfo> rows={methodologies} rowKey={(m) => m.slug} columns={methodCols} />
        </Card>
      </div>
    </>
  );
}
