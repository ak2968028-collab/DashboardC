import { DonutChart, SimpleBarChart } from "@/components/charts";
import { useDashboard } from "@/components/DashboardContext";
import { Alert, Badge, Card, Grid, PageTitle, Stat, WithVillage } from "@/components/ui";
import { fmtOpt, mean, num } from "@/lib/format";

export default function DemographyPage() {
  const { allVillages, year } = useDashboard();
  return (
    <WithVillage>
      {(v) => {
        const activeYear = v.year ?? year;
        const area = v.subdistrict ?? v.district;
        const peers = allVillages.filter((x) => (x.subdistrict ?? x.district) === area);
        const benchmark = `${area} Mean`;
        const comparison = [
          { category: "Residents", village: num(v.total_residents), block: Math.round(mean(peers.map((x) => x.total_residents))) },
          { category: "Households", village: num(v.total_households), block: Math.round(mean(peers.map((x) => x.total_households))) },
        ];
        const avgHhSize =
          v.total_residents != null && v.total_households && v.total_households > 0
            ? (v.total_residents / v.total_households).toFixed(2)
            : "No data";
        return (
          <>
            <PageTitle infoSlug="demography">Demographic Profile ({activeYear})</PageTitle>
            <Badge kind={v.demographics_is_estimate ? "derived" : "observed"}>
              {v.demographics_is_estimate
                ? `MODELLED PROJECTION (${activeYear} · CENSUS 2011 + 1.1166%/YR TGPP)`
                : "OBSERVED CENSUS 2011 SURVEY DATA"}
            </Badge>
            {v.total_residents == null && (
              <Alert kind="info">
                Urban / statutory town rows with unlinked PCA population remain <b>No data</b> (NULL), never 0.
              </Alert>
            )}
            <Grid cols={4}>
              <Stat label="Total Residents" value={fmtOpt(v.total_residents)} infoSlug="demography" />
              <Stat label="Total Households" value={fmtOpt(v.total_households)} infoSlug="demography" />
              <Stat label="Avg Household Size" value={avgHhSize} infoSlug="demography" />
              <Stat
                label="Male / Female Baseline"
                value={v.total_male != null ? `${fmtOpt(v.total_male)} / ${fmtOpt(v.total_female)}` : "No data"}
                infoSlug="demography"
              />
            </Grid>
            <Grid cols={2}>
              <Card title="Gender Composition (Census Reference)" infoSlug="demography">
                <DonutChart
                  data={[
                    { name: "Male Residents", value: num(v.total_male) },
                    { name: "Female Residents", value: num(v.total_female) },
                  ]}
                  colors={["#1976d2", "#e91e63"]}
                  height={320}
                  decimals={0}
                />
              </Card>
              <Card title={`Comparison with ${area} Sub-district Benchmark (${activeYear})`} infoSlug="demography">
                <SimpleBarChart
                  data={comparison}
                  category="category"
                  series={[
                    { key: "village", name: "This Village", color: "#2e7d32" },
                    { key: "block", name: benchmark, color: "#90a4ae" },
                  ]}
                  decimals={0}
                  height={320}
                />
              </Card>
            </Grid>
          </>
        );
      }}
    </WithVillage>
  );
}
