import { SimpleBarChart } from "@/components/charts";
import { useDashboard } from "@/components/DashboardContext";
import { Alert, Badge, Card, DataTable, Grid, MetricCard, PageTitle, WithVillage, type Column } from "@/components/ui";
import { fmtOpt, mean, num } from "@/lib/format";

export default function EnergyPage() {
  const { allVillages, year } = useDashboard();
  return (
    <WithVillage>
      {(v) => {
        const activeYear = v.year ?? year;
        const lpgMonths = v.lpg_months_covered ?? (activeYear === 2026 ? 10 : 12);
        const area = v.subdistrict ?? v.district;
        const areaAvg = mean(allVillages.filter((x) => (x.subdistrict ?? x.district) === area).map((x) => x.electricity_monthly_kwh));

        const lpg2026 = v.lpg_monthly_2026;
        const monthRows = lpg2026
          ? [
              { month: "Jan 2026", kg: lpg2026.jan_kg },
              { month: "Feb 2026", kg: lpg2026.feb_kg },
              { month: "Mar 2026", kg: lpg2026.mar_kg },
              { month: "Apr 2026", kg: lpg2026.apr_kg },
              { month: "May 2026", kg: lpg2026.may_kg },
              { month: "Jun 2026", kg: lpg2026.jun_kg },
              { month: "Jul 2026", kg: lpg2026.jul_kg },
              { month: "Aug 2026", kg: lpg2026.aug_kg },
              { month: "Sep 2026", kg: lpg2026.sep_kg },
              { month: "Oct 2026", kg: lpg2026.oct_kg },
            ]
          : [];
        const monthCols: Column<{ month: string; kg: number | null }>[] = [
          { key: "month", label: "Month (2026 Partial PPAC)" },
          { key: "kg", label: "LPG Demand (kg)", numeric: true, infoSlug: "lpg", render: (r) => fmtOpt(r.kg, 1) },
        ];

        return (
          <>
            <PageTitle infoSlug="electricity">Household &amp; Rural Energy Consumption ({activeYear})</PageTitle>
            <Badge kind="derived">MODELLED RESIDENTIAL ENERGY PROXIES (REDI / PPAC / HCES 2023-24)</Badge>
            {(activeYear === 2026 || v.lpg_is_partial_year) && (
              <Alert kind="warning">
                <b>2026 LPG Partial Coverage:</b> PPAC LPG estimates in 2026 cover <b>Jan–Oct (10 months)</b> only
                (Nov–Dec omitted). Electricity and Firewood cover 12 months.
              </Alert>
            )}
            <Grid cols={3}>
              <MetricCard
                label={`LPG Consumption (${lpgMonths} mo)`}
                color="#f57c00"
                value={v.lpg_monthly_kg != null ? `${fmtOpt(v.lpg_monthly_kg, 1)} kg/mo` : "No data"}
                sub={v.lpg_monthly_kg != null ? `${fmtOpt(num(v.lpg_monthly_kg) * lpgMonths, 1)} kg across ${lpgMonths} mo` : "Sadar / uninhabited blank"}
                infoSlug="lpg"
              />
              <MetricCard
                label="Firewood / Biomass Burned"
                color="#8d6e63"
                value={v.firewood_monthly_kg != null ? `${fmtOpt(v.firewood_monthly_kg, 1)} kg/mo` : "No data"}
                sub={
                  v.firewood_low_kg != null
                    ? `Range: ${fmtOpt(v.firewood_low_kg, 0)}–${fmtOpt(v.firewood_high_kg, 0)} kg/mo`
                    : "Sadar / missing HH-14 blank"
                }
                infoSlug="firewood"
              />
              <MetricCard
                label="Residential Electricity"
                color="#0288d1"
                value={v.electricity_monthly_kwh != null ? `${fmtOpt(v.electricity_monthly_kwh, 1)} kWh/mo` : "No data"}
                sub={
                  v.electricity_kwh_low != null
                    ? `Low–High: ${fmtOpt(v.electricity_kwh_low, 0)}–${fmtOpt(v.electricity_kwh_high, 0)} kWh/mo`
                    : "REDI 62 kWh/HH/mo proxy"
                }
                infoSlug="electricity"
              />
            </Grid>
            <Grid cols={2}>
              <Card title="Biomass vs LPG Solid/Gas Fuel Volumes (kg/month)" infoSlug="firewood">
                <SimpleBarChart
                  data={[
                    { fuel: "LPG (kg/month)", value: num(v.lpg_monthly_kg) },
                    { fuel: "Firewood (kg/month)", value: num(v.firewood_monthly_kg) },
                  ]}
                  category="fuel"
                  series={[{ key: "value", name: "Consumption" }]}
                  rowColors={["#f57c00", "#8d6e63"]}
                  height={320}
                />
              </Card>
              <Card title={`Electricity Demand vs ${area} Benchmark (kWh/month)`} infoSlug="electricity">
                <SimpleBarChart
                  data={[
                    { scope: v.village_name, value: num(v.electricity_monthly_kwh) },
                    { scope: `${area} Mean`, value: Math.round(areaAvg * 10) / 10 },
                  ]}
                  category="scope"
                  series={[{ key: "value", name: "kWh/month" }]}
                  rowColors={["#0288d1", "#78909c"]}
                  height={320}
                />
              </Card>
            </Grid>
            {monthRows.length > 0 && activeYear === 2026 && (
              <Card title="2026 Monthly LPG Series (Jan–Oct 2026, kg)" infoSlug="lpg">
                <DataTable rows={monthRows} columns={monthCols} rowKey={(r) => r.month} />
              </Card>
            )}
          </>
        );
      }}
    </WithVillage>
  );
}
