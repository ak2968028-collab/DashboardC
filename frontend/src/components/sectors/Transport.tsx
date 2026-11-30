import { useDashboard } from "@/components/DashboardContext";
import { Alert, Badge, Grid, PageTitle, Stat, WithVillage } from "@/components/ui";
import { fmtOpt, num } from "@/lib/format";

export default function TransportPage() {
  const { year } = useDashboard();
  return (
    <WithVillage>
      {(v) => {
        const activeYear = v.year ?? year;
        const households = num(v.total_households);
        const ratio = households > 0 && v.motorbikes_count != null ? v.motorbikes_count / households : null;
        return (
          <>
            <PageTitle infoSlug="transport">Rural Transportation &amp; Fuel Consumption ({activeYear})</PageTitle>
            <Badge kind="derived">
              NFHS-5 &amp; VAHAN UP65 2-WHEELER ESTIMATE ({v.estimate_status ?? "survey"}{activeYear === 2026 ? " · PROVISIONAL" : ""})
            </Badge>
            {activeYear === 2026 && (
              <Alert kind="info">
                2026 Petrol &amp; Motorbike estimates are <b>provisional</b> (scaled from UP65 VAHAN registrations through 23 Nov 2026).
              </Alert>
            )}
            <Grid cols={3}>
              <Stat label="2-Wheeler Motorbikes" value={v.motorbikes_count != null ? `${fmtOpt(v.motorbikes_count)} vehicles` : "No data"} infoSlug="transport" />
              <Stat label="Monthly Petrol Consumption" value={v.petrol_monthly_litres != null ? `${fmtOpt(v.petrol_monthly_litres, 1)} Litres` : "No data"} infoSlug="transport" />
              <Stat label="Annual Fuel Volume" value={v.petrol_monthly_litres != null ? `${fmtOpt(num(v.petrol_monthly_litres) * 12, 1)} Litres/yr` : "No data"} infoSlug="transport" />
            </Grid>
            <Alert kind="info">
              <b>Motorization Rate:</b> {ratio != null ? `${ratio.toFixed(2)} modelled motorbikes per household` : "No data"} in {v.village_name} ({activeYear}).
            </Alert>
          </>
        );
      }}
    </WithVillage>
  );
}
