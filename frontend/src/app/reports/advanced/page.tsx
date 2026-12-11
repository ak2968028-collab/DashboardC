"use client";

import Link from "next/link";
import { useState } from "react";
import { FileChartColumn, FileText, Home, Lock, LogIn } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useDashboard } from "@/components/DashboardContext";
import { ReportComparison } from "@/components/ReportContents";
import { Alert, CarbonLoader, Card, PageTitle, WithVillage } from "@/components/ui";
import { advancedReportUrl, downloadFile, errorText, reportPdfUrl } from "@/lib/api";
import type { VillageDetails } from "@/lib/types";

export default function AdvancedReportPage() {
  const { user, ready } = useAuth();
  return (
    <>
      <PageTitle>📊 Advanced Village Report</PageTitle>
      <p>
        A detailed planning PDF accessible only to <b>Admin and Supervisor (Pradhan)</b> accounts after login.
        Its purpose is to help the village <b>plan</b> (which sources to tackle first in the Gram Panchayat Development Plan),{" "}
        <b>compare</b> itself with its block and the district, <b>act</b> (savings from realistic cuts, practical actions and schemes) and{" "}
        <b>track</b> progress after updating the village data on the dashboard.
      </p>
      {!ready ? (
        <CarbonLoader label="Checking login…" />
      ) : user ? (
        <WithVillage>{(v) => <Download village={v} />}</WithVillage>
      ) : (
        <Alert kind="info">
          <Lock size={14} /> Only <b>Admin</b> and <b>Supervisor</b> login can access the Advanced Report.
          The <Link href="/reports">Basic Report</Link> is open for all.
          <Link href="/login" className="btn primary" style={{ marginLeft: 8 }}><LogIn size={16} /> Admin / Supervisor login</Link>
        </Alert>
      )}
      <h5 className="card-title section-gap">What is in each report</h5>
      <ReportComparison highlight="advanced" />
    </>
  );
}

function Download({ village }: { village: VillageDetails }) {
  const { user } = useAuth();
  const { allVillages, selectVillage } = useDashboard();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A Pradhan's own village, when it is on the dashboard and not the one selected.
  const own = user?.village_code && user.village_code !== village.village_code
    ? allVillages.find((x) => x.village_code === user.village_code)
    : undefined;

  async function download() {
    setBusy(true);
    setError(null);
    try {
      await downloadFile(advancedReportUrl(village.village_code), `Advanced_Village_Report_${village.village_code}.pdf`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={`Advanced Report · ${village.village_name}`}>
      <p className="caption">
        About 13 pages, A4: executive summary, full inventory, district emission map, the village in 3D with land
        cover, emission maps inside the village, benchmarking and district ranking, reduction opportunities and Carbon
        Lab scenarios, data quality checks, data still needed and the methodology annex. Choose another village with the
        selector above.
      </p>
      {own && (
        <p>
          <button className="btn" onClick={() => selectVillage(own.village_code)}>
            <Home size={16} /> Switch to my village ({own.village_name})
          </button>
        </p>
      )}
      <div className="controls">
        <button className="btn primary" onClick={download} disabled={busy}>
          <FileChartColumn size={16} /> {busy ? "Preparing report…" : "Download Advanced Report (PDF)"}
        </button>
        <a className="btn" href={reportPdfUrl(village.village_code)} download><FileText size={16} /> Basic Report</a>
      </div>
      {error && <Alert kind="error">❌ {error}</Alert>}
    </Card>
  );
}
