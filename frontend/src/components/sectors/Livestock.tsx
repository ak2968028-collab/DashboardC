import { SimpleBarChart } from "@/components/charts";
import { useDashboard } from "@/components/DashboardContext";
import { Alert, Badge, Card, DataTable, Grid, PageTitle, Stat, WithVillage, type Column } from "@/components/ui";
import { fmtOpt, num } from "@/lib/format";

interface LivestockRow {
  species: string;
  count: number | null;
  factor: string;
  co2e: number | null;
  slug: string;
}

export default function LivestockPage() {
  const { year } = useDashboard();
  return (
    <WithVillage>
      {(v) => {
        const activeYear = v.year ?? year;
        const rows: LivestockRow[] = [
          { species: "Dairy Cattle / Cows", count: v.cows_count, factor: "980.0 kg CO₂e/hd/yr", co2e: v.cattle_co2e_t_yr, slug: "cattle_buffalo" },
          { species: "Buffalo (Indian Riverine/Swamp)", count: v.buffalo_count, factor: "1,596.0 kg CO₂e/hd/yr", co2e: v.buffalo_co2e_t_yr, slug: "cattle_buffalo" },
          { species: "Goats (Caprine)", count: v.goats_count, factor: "145.6 kg CO₂e/hd/yr", co2e: v.goats_count != null ? (v.goats_count * 145.6) / 1000 : null, slug: "goats" },
          { species: "Sheep (Ovine)", count: v.sheep_count, factor: "145.6 kg CO₂e/hd/yr", co2e: v.sheep_count != null ? (v.sheep_count * 145.6) / 1000 : null, slug: "sheep" },
        ];
        const cols: Column<LivestockRow>[] = [
          { key: "species", label: "Species Group" },
          { key: "count", label: `Head Count (${activeYear})`, numeric: true, infoSlug: "cattle_buffalo", render: (r) => fmtOpt(r.count) },
          { key: "factor", label: "IPCC Factor", infoSlug: "carbon_inventory" },
          { key: "co2e", label: "Methane Emissions (t CO₂e/yr)", numeric: true, render: (r) => <b>{fmtOpt(r.co2e, 2)}</b> },
        ];

        return (
          <>
            <PageTitle infoSlug="cattle_buffalo">Livestock Population &amp; Enteric CH₄ Inventory ({activeYear})</PageTitle>
            <Badge kind="derived">DAHD 20TH LIVESTOCK CENSUS + BLOCK/DISTRICT CAGR PROJECTIONS</Badge>
            {(v.cows_count == null || v.sheep_count == null) && (
              <Alert kind="info">
                Unmatched DAHD crosswalk rows remain <b>No data</b> (NULL) rather than 0, preserving conservative lower-bound district sums.
              </Alert>
            )}
            <Grid cols={5}>
              <Stat label="Dairy Cattle / Cows" value={v.cows_count != null ? `${fmtOpt(v.cows_count)} head` : "No data"} infoSlug="cattle_buffalo" />
              <Stat label="Buffalo" value={v.buffalo_count != null ? `${fmtOpt(v.buffalo_count)} head` : "No data"} infoSlug="cattle_buffalo" />
              <Stat label="Goats (Caprine)" value={v.goats_count != null ? `${fmtOpt(v.goats_count)} head` : "No data"} infoSlug="goats" />
              <Stat label="Sheep (Ovine)" value={v.sheep_count != null ? `${fmtOpt(v.sheep_count)} head` : "No data"} infoSlug="sheep" />
              <Stat label="Total Livestock" value={v.total_livestock != null ? `${fmtOpt(v.total_livestock)} head` : "No data"} infoSlug="cattle_buffalo" />
            </Grid>
            <div className="split">
              <Card title={`Livestock Herd Composition (${v.village_name}, ${activeYear})`} infoSlug="cattle_buffalo">
                <SimpleBarChart
                  data={[
                    { species: "Cattle / Cows", count: num(v.cows_count) },
                    { species: "Buffalo", count: num(v.buffalo_count) },
                    { species: "Goats", count: num(v.goats_count) },
                    { species: "Sheep", count: num(v.sheep_count) },
                  ]}
                  category="species"
                  series={[{ key: "count", name: "Count" }]}
                  rowColors={["#4e342e", "#d84315", "#ffb300", "#8d6e63"]}
                  decimals={0}
                />
              </Card>
              <Card title="Species Carbon & Factor Breakdown" infoSlug="cattle_buffalo">
                <DataTable rows={rows} columns={cols} rowKey={(r) => r.species} />
              </Card>
            </div>
          </>
        );
      }}
    </WithVillage>
  );
}
