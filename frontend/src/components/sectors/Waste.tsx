import { useDashboard } from "@/components/DashboardContext";
import { Badge, Grid, PageTitle, Stat, WithVillage } from "@/components/ui";
import { fmtOpt, num } from "@/lib/format";

export default function WastePage() {
  const { year } = useDashboard();
  return (
    <WithVillage>
      {(v) => {
        const activeYear = v.year ?? year;
        const monthly = v.waste_monthly_kg;
        const pop = num(v.total_residents);
        const perCapitaDaily = pop > 0 && monthly != null ? (monthly * 12) / 365 / pop : null;
        return (
          <>
            <PageTitle infoSlug="solid_waste">Solid Waste Generation ({activeYear})</PageTitle>
            <Badge kind="derived">MODELLED ESTIMATE (SBM-G 0.08 KG/PERSON/DAY)</Badge>
            <Grid cols={3}>
              <Stat label="Monthly Waste Generated" value={monthly != null ? `${fmtOpt(monthly, 1)} kg/month` : "No data"} infoSlug="solid_waste" />
              <Stat label="Annual Solid Waste" value={monthly != null ? `${fmtOpt((monthly * 12) / 1000, 2)} Tonnes/yr` : "No data"} infoSlug="solid_waste" />
              <Stat label="Per Capita Rate" value={perCapitaDaily != null ? `${perCapitaDaily.toFixed(3)} kg/capita/day` : "No data"} infoSlug="solid_waste" />
            </Grid>
          </>
        );
      }}
    </WithVillage>
  );
}
