import Link from "next/link";
import { Check, Lock, Minus } from "lucide-react";

/** Report sections: [title, purpose, in basic report?] (every section is in the advanced report). */
export const REPORT_SECTIONS: [string, string, boolean][] = [
  ["Purpose of the report", "Who the report is for and which questions it answers.", true],
  ["Village at a glance", "Residents, households, area and the total and per-person carbon footprint.", true],
  ["Carbon footprint by source", "Tonnes of CO₂e per year from LPG, firewood, electricity, petrol, waste and livestock, with a pie chart.", true],
  ["Location maps (village polygons)", "Varanasi district with 1,334 units (1,295 rural villages across 8 CD blocks + 39 Sadar urban/peri-urban units), plus a close-up of the village boundary.", true],
  ["How the numbers are calculated", "Activity × emission factor, in plain language.", true],
  ["Executive summary", "Automatic key findings: priority sources, comparison and rank.", false],
  ["Full village inventory", "Every modelled activity value: demography, land use, water, energy, transport, waste and livestock — per year and per household.", false],
  ["Calculation for each source", "Activity, emission factor and result line by line, so figures can be checked.", false],
  ["District emission map", "All village polygons shaded by emissions per person, showing high- and low-emission clusters.", false],
  ["The village in 3D (Carbon Lab)", "3D and plan views built from the khasra parcels, coloured by satellite land cover, with houses on the built-up land.", false],
  ["Emission maps inside the village", "Where each source's emissions fall within the village (per-hectare cells from the GeoServer emission rasters).", false],
  ["Benchmarking", "Village vs. its block vs. the district, per person and per source, and the village's rank.", false],
  ["District ranking", "The village's rank among all villages for seven indicators, as on the Village Ranking map.", false],
  ["Reduction opportunities", "Savings from 10% and 25% cuts per source, practical actions and relevant government schemes.", false],
  ["Carbon Lab scenarios", "Clean cooking, rooftop solar, e-mobility, composting, all four together, and unchecked growth.", false],
  ["Data source & quality checks", "Where the data came from, the last approved Pradhan update, and consistency warnings.", false],
  ["Data still needed", "What is estimated today and which data would make the next edition more accurate.", false],
  ["Annex: factors, method & glossary", "Every emission factor with its reference, the IPCC Tier 1 method and key terms.", false],
];

export function ReportComparison({ highlight }: { highlight: "basic" | "advanced" }) {
  return (
    <div className="table-wrap">
      <table className="data-table report-compare">
        <thead>
          <tr>
            <th>Section</th>
            <th>Purpose</th>
            <th className={highlight === "basic" ? "hl" : undefined}>Basic</th>
            <th className={highlight === "advanced" ? "hl" : undefined}>Advanced</th>
          </tr>
        </thead>
        <tbody>
          {REPORT_SECTIONS.map(([title, purpose, basic]) => (
            <tr key={title}>
              <td><b>{title}</b></td>
              <td>{purpose}</td>
              <td className={highlight === "basic" ? "hl" : undefined}>
                {basic ? <Check size={16} className="yes" aria-label="Included" /> : <Minus size={16} className="no" aria-label="Not included" />}
              </td>
              <td className={highlight === "advanced" ? "hl" : undefined}><Check size={16} className="yes" aria-label="Included" /></td>
            </tr>
          ))}
          <tr>
            <td><b>Who can download</b></td>
            <td>Basic report is free for all users. Advanced report requires Admin or Supervisor login.</td>
            <td className={highlight === "basic" ? "hl" : undefined}>All users (Public)</td>
            <td className={highlight === "advanced" ? "hl" : undefined}>
              <span className="nowrap"><Lock size={13} /> <Link href="/login">Admin &amp; Supervisor</Link></span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
