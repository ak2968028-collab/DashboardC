"use client";

import { DonutChart, SimpleBarChart } from "@/components/charts";
import { useDashboard } from "@/components/DashboardContext";
import {
  Alert, Badge, Card, DataTable, Grid, MetricCard, PageTitle, WithVillage, type Column,
} from "@/components/ui";
import { SCALES, scaleColors } from "@/lib/colors";
import { fmt, fmtOpt, num } from "@/lib/format";
import type { YearlyHistoryRow } from "@/lib/types";

interface CarbonRow {
  key: string;
  sector: string;
  activity: string;
  factor: string;
  basis: string;
  co2e: number | null;
  sharePct: number;
  infoSlug: string;
  infoNote: string;
}

export default function CarbonPage() {
  const { year } = useDashboard();

  return (
    <WithVillage>
      {(v) => {
        const activeYear = v.year ?? year;
        const lpgMonths = v.lpg_months_covered ?? (activeYear === 2026 ? 10 : 12);
        const total = num(v.total_co2e_t_yr);
        const energy = num(v.energy_total_co2e_t_yr);

        const sectors = [
          { sector: "Firewood Biomass", value: num(v.firewood_co2e_t_yr) },
          { sector: "Buffalo Enteric & Manure", value: num(v.buffalo_co2e_t_yr) },
          { sector: "Cattle Enteric & Manure", value: num(v.cattle_co2e_t_yr) },
          { sector: "Electricity (Grid 0.820)", value: num(v.electricity_co2e_t_yr) },
          { sector: "LPG Cooking", value: num(v.lpg_co2e_t_yr) },
          { sector: "Motorbike Petrol", value: num(v.transport_co2e_t_yr) },
          { sector: "Goat & Sheep Enteric", value: num(v.goat_sheep_co2e_t_yr) },
          { sector: "Solid Waste", value: num(v.waste_co2e_t_yr) },
        ];

        const tableRows: CarbonRow[] = [
          {
            key: "lpg",
            sector: "LPG Cooking",
            activity: `${fmtOpt(v.lpg_monthly_kg, 1)} kg/mo × ${lpgMonths} mo`,
            factor: "2.984 kg CO₂e / kg",
            basis: lpgMonths === 10 ? "IPCC 2006 (Jan–Oct 10 mo)" : "IPCC 2006 (12 mo)",
            co2e: v.lpg_co2e_t_yr,
            sharePct: total > 0 ? (num(v.lpg_co2e_t_yr) / total) * 100 : 0,
            infoSlug: "lpg",
            infoNote: `${activeYear} uses ${lpgMonths} months of LPG demand (${v.lpg_is_partial_year ? "Jan–Oct partial year" : "full 12 months"}).`,
          },
          {
            key: "firewood",
            sector: "Firewood Biomass",
            activity: `${fmtOpt(v.firewood_monthly_kg, 1)} kg/mo × 12 mo`,
            factor: "1.747 kg CO₂e / kg",
            basis: "MoEFCC / IPCC 2006",
            co2e: v.firewood_co2e_t_yr,
            sharePct: total > 0 ? (num(v.firewood_co2e_t_yr) / total) * 100 : 0,
            infoSlug: "firewood",
            infoNote: `Sensitivity range: ${fmtOpt(v.firewood_low_kg, 0)} – ${fmtOpt(v.firewood_high_kg, 0)} kg/month.`,
          },
          {
            key: "electricity",
            sector: "Grid Electricity (Project Assumption 0.820)",
            activity: `${fmtOpt(v.electricity_monthly_kwh, 0)} kWh/mo × 12 mo`,
            factor: "0.820 kg CO₂ / kWh",
            basis: "Project assumption (CEA v20: 0.727)",
            co2e: v.electricity_co2e_t_yr,
            sharePct: total > 0 ? (num(v.electricity_co2e_t_yr) / total) * 100 : 0,
            infoSlug: "electricity",
            infoNote: `CEA 0.727 baseline alternative = ${fmtOpt(v.electricity_cea727_co2e_t_yr, 2)} t CO₂e/yr.`,
          },
          {
            key: "transport",
            sector: "Motorbike Petrol Transport",
            activity: `${fmtOpt(v.petrol_monthly_litres, 1)} L/mo × 12 mo`,
            factor: "2.310 kg CO₂e / L",
            basis: v.estimate_status ?? "IPCC 2006 Mobile",
            co2e: v.transport_co2e_t_yr,
            sharePct: total > 0 ? (num(v.transport_co2e_t_yr) / total) * 100 : 0,
            infoSlug: "transport",
            infoNote: `${fmtOpt(v.motorbikes_count)} motorbikes modeled (${v.estimate_status ?? "secondary estimate"}).`,
          },
          {
            key: "waste",
            sector: "Rural Solid Waste",
            activity: `${fmtOpt(v.waste_monthly_kg, 1)} kg/mo × 12 mo`,
            factor: "0.450 kg CO₂e / kg",
            basis: "IPCC FOD Rural (GWP 28)",
            co2e: v.waste_co2e_t_yr,
            sharePct: total > 0 ? (num(v.waste_co2e_t_yr) / total) * 100 : 0,
            infoSlug: "solid_waste",
            infoNote: "SBM-G 0.08 kg/person/day rural generation norm.",
          },
          {
            key: "cattle",
            sector: "Cattle (all)",
            activity: `${fmtOpt(v.cows_count)} head`,
            factor: "980.0 kg CO₂e / head / yr",
            basis: "IPCC 2006 Vol 4 Ch 10 (all cattle)",
            co2e: v.cattle_co2e_t_yr,
            sharePct: total > 0 ? (num(v.cattle_co2e_t_yr) / total) * 100 : 0,
            infoSlug: "cattle_buffalo",
            infoNote: "Projected from DAHD 2019 20th Livestock Census using block CAGR.",
          },
          {
            key: "buffalo",
            sector: "Buffalo (Indian Riverine/Swamp)",
            activity: `${fmtOpt(v.buffalo_count)} head`,
            factor: "1,596.0 kg CO₂e / head / yr",
            basis: "IPCC 2006 Vol 4 (55+2 kg CH₄ × 28)",
            co2e: v.buffalo_co2e_t_yr,
            sharePct: total > 0 ? (num(v.buffalo_co2e_t_yr) / total) * 100 : 0,
            infoSlug: "cattle_buffalo",
            infoNote: "Includes buffalo enteric fermentation + manure CH4 (1,596 kg CO2e/head/yr).",
          },
          {
            key: "goat_sheep",
            sector: "Goats & Sheep",
            activity: `${fmtOpt(v.goats_count)} goats · ${fmtOpt(v.sheep_count)} sheep`,
            factor: "145.6 kg CO₂e / head / yr",
            basis: "IPCC 2006 Vol 4 Small Ruminants",
            co2e: v.goat_sheep_co2e_t_yr,
            sharePct: total > 0 ? (num(v.goat_sheep_co2e_t_yr) / total) * 100 : 0,
            infoSlug: "goats",
            infoNote: "Covers unmatched-blank rule across DAHD 2019 crosswalk.",
          },
        ];

        const carbonCols: Column<CarbonRow>[] = [
          {
            key: "sector",
            label: "Emission Source",
            render: (r) => <b>{r.sector}</b>,
          },
          { key: "activity", label: "Annual / Monthly Activity", infoSlug: "demography" },
          { key: "factor", label: "Emission Factor", infoSlug: "carbon_inventory" },
          { key: "basis", label: "Accounting Basis" },
          {
            key: "co2e",
            label: `Carbon (${activeYear}, t CO₂e/yr)`,
            numeric: true,
            infoSlug: "carbon_inventory",
            render: (r) => <b>{fmtOpt(r.co2e, 2)}</b>,
          },
          {
            key: "sharePct",
            label: "Share",
            numeric: true,
            render: (r) => (r.co2e == null ? "—" : `${r.sharePct.toFixed(1)}%`),
          },
        ];

        const historyRows: YearlyHistoryRow[] = [...(v.yearly_history ?? [])].sort((a, b) => a.year - b.year);
        const historyCols: Column<YearlyHistoryRow>[] = [
          {
            key: "year",
            label: "Year",
            render: (r) => <b>{r.year}{r.year === 2026 ? " (Jan–Oct LPG)" : r.year === 2025 ? " (Default)" : ""}</b>,
          },
          {
            key: "total_residents",
            label: "Residents",
            numeric: true,
            infoSlug: "demography",
            render: (r) => fmtOpt(r.total_residents),
          },
          {
            key: "lpg_co2e_t_yr",
            label: "LPG (t)",
            numeric: true,
            infoSlug: "lpg",
            render: (r) => fmtOpt(r.lpg_co2e_t_yr, 2),
          },
          {
            key: "firewood_co2e_t_yr",
            label: "Firewood (t)",
            numeric: true,
            infoSlug: "firewood",
            render: (r) => fmtOpt(r.firewood_co2e_t_yr, 2),
          },
          {
            key: "electricity_co2e_t_yr",
            label: "Electricity (t)",
            numeric: true,
            infoSlug: "electricity",
            render: (r) => fmtOpt(r.electricity_co2e_t_yr, 2),
          },
          {
            key: "transport_co2e_t_yr",
            label: "Transport (t)",
            numeric: true,
            infoSlug: "transport",
            render: (r) => fmtOpt(r.transport_co2e_t_yr, 2),
          },
          {
            key: "waste_co2e_t_yr",
            label: "Waste (t)",
            numeric: true,
            infoSlug: "solid_waste",
            render: (r) => fmtOpt(r.waste_co2e_t_yr, 2),
          },
          {
            key: "cattle_co2e_t_yr",
            label: "Cattle (t)",
            numeric: true,
            infoSlug: "cattle_buffalo",
            render: (r) => fmtOpt(r.cattle_co2e_t_yr, 2),
          },
          {
            key: "buffalo_co2e_t_yr",
            label: "Buffalo (t)",
            numeric: true,
            infoSlug: "cattle_buffalo",
            render: (r) => fmtOpt(r.buffalo_co2e_t_yr, 2),
          },
          {
            key: "goat_sheep_co2e_t_yr",
            label: "Goat/Sheep (t)",
            numeric: true,
            infoSlug: "goats",
            render: (r) => fmtOpt(r.goat_sheep_co2e_t_yr, 2),
          },
          {
            key: "total_co2e_t_yr",
            label: "Total (t CO₂e/yr)",
            numeric: true,
            infoSlug: "carbon_inventory",
            render: (r) => <b>{fmtOpt(r.total_co2e_t_yr, 2)}</b>,
          },
          {
            key: "per_capita_co2e_kg_yr",
            label: "Per Capita (kg)",
            numeric: true,
            render: (r) => fmtOpt(r.per_capita_co2e_kg_yr, 1),
          },
        ];

        return (
          <>
            <PageTitle infoSlug="carbon_inventory">
              Village Greenhouse Gas Accounting &amp; Carbon DataTable ({activeYear})
            </PageTitle>
            <Badge kind="derived">
              IPCC 2006 TIER-1 + MULTI-YEAR MODEL ({activeYear}{activeYear === 2026 ? " · PARTIAL 10-MO LPG" : " · COMPLETE 12-MO"})
            </Badge>

            {(activeYear === 2026 || v.lpg_is_partial_year) && (
              <Alert kind="warning">
                <b>2026 Partial-Year Note:</b> LPG estimates for 2026 cover <b>January–October (10 months)</b> only as
                reported in the PPAC workbook. Annualised carbon accounting scales 2026 LPG by 10 months instead of 12,
                and Transport 2026 is provisional (scaled from Nov YTD VAHAN). Switch the top-bar year selector to{" "}
                <b>2025</b> for the complete 12-month inventory.
              </Alert>
            )}

            <Grid cols={4}>
              <MetricCard
                label={`Total Village Carbon (${activeYear})`}
                color="#d32f2f"
                value={`${fmt(total, 2)} t`}
                sub="Tonnes CO₂e / year across 8 sources"
                infoSlug="carbon_inventory"
              />
              <MetricCard
                label="Per Capita Footprint"
                color="#f57c00"
                value={`${fmtOpt(v.per_capita_co2e_kg_yr, 1)} kg`}
                sub="kg CO₂e / person / year"
                infoSlug="demography"
              />
              <MetricCard
                label="Energy Sector Emissions"
                color="#1976d2"
                value={`${fmt(energy, 2)} t`}
                sub={`CEA 0.727 alt: ${fmtOpt(v.electricity_cea727_co2e_t_yr, 2)} t elec`}
                infoSlug="electricity"
              />
              <MetricCard
                label="Livestock + Waste + Transport"
                color="#388e3c"
                value={`${fmt(total - energy, 2)} t`}
                sub={`Cattle ${fmtOpt(v.cattle_co2e_t_yr, 1)} · Buffalo ${fmtOpt(v.buffalo_co2e_t_yr, 1)} t`}
                infoSlug="cattle_buffalo"
              />
            </Grid>

            <Card
              title={`Carbon Emission DataTable — ${v.village_name} (${activeYear})`}
              infoSlug="carbon_inventory"
              infoNote="Click any (i) badge in column headers to read the source PDF methodology and formula."
            >
              <DataTable rows={tableRows} columns={carbonCols} rowKey={(r) => r.key} />
            </Card>

            <div className="split" style={{ marginTop: 14 }}>
              <Card title="Sectoral GHG Emissions Breakdown (8 Sources)" infoSlug="carbon_inventory">
                <SimpleBarChart
                  data={sectors}
                  category="sector"
                  series={[{ key: "value", name: "t CO₂e/yr" }]}
                  rowColors={scaleColors(sectors.map((s) => s.value), SCALES.reds)}
                  horizontal
                  decimals={2}
                  valueLabel="Emissions (t CO₂e/year)"
                />
              </Card>
              <Card title="Sectoral Contribution Share" infoSlug="carbon_inventory">
                <DonutChart data={sectors.map((s) => ({ name: s.sector, value: s.value }))} decimals={2} />
              </Card>
            </div>

            {historyRows.length > 0 && (
              <Card title={`Multi-Year Emissions Trajectory (2024–2026) — ${v.village_name}`} infoSlug="carbon_inventory">
                <DataTable rows={historyRows} columns={historyCols} rowKey={(r) => String(r.year)} />
              </Card>
            )}
          </>
        );
      }}
    </WithVillage>
  );
}
