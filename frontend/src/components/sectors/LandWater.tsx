import { DonutChart, SimpleBarChart } from "@/components/charts";
import { Alert, Badge, Card, DataTable, Grid, PageTitle, Stat, WithVillage, type Column } from "@/components/ui";
import { fmtOpt, num } from "@/lib/format";

interface WaterRow {
  metric: string;
  value: string;
  source: string;
  infoSlug: string;
}

export default function LandWaterPage() {
  return (
    <WithVillage>
      {(v) => {
        const land = [
          { name: "Agricultural (Net Sown)", value: num(v.agri_area_ha) },
          { name: "Built-up / Non-Agri", value: num(v.builtup_area_ha) },
          { name: "Forest", value: num(v.forest_area_ha) },
          { name: "Barren", value: num(v.barren_area_ha) },
          { name: "Fallow / Culturable", value: num(v.culturable_waste_ha) + num(v.fallow_land_ha) },
          { name: "Remaining", value: num(v.remaining_area_ha) },
        ];
        const landColors = ["#4caf50", "#ff9800", "#2e7d32", "#8d6e63", "#cddc39", "#90a4ae"];
        const shown = land.map((d, i) => ({ ...d, color: landColors[i] })).filter((d) => d.value > 0);
        const water = [
          { type: "JRC Total Water", area: num(v.total_water_area_ha) },
          { type: "Ponds / Tanks", area: num(v.pond_area_ha) },
          { type: "Rivers", area: num(v.river_area_ha) },
          { type: "Streams / Drains", area: num(v.stream_drain_area_ha) },
          { type: "Canals", area: num(v.canal_area_ha) },
        ];
        const waterDetails: WaterRow[] = [
          { metric: "JRC Surface Water Total", value: `${fmtOpt(v.total_water_area_ha, 2)} ha`, source: "JRC GSW v1.5 (2024)", infoSlug: "water_resources" },
          { metric: "Pond / Tank Area", value: `${fmtOpt(v.pond_area_ha, 2)} ha`, source: v.pond_area_source ?? "WBC-1 / JRC", infoSlug: "water_resources" },
          { metric: "Water Bodies Count (WBC-1)", value: fmtOpt(v.wbc_water_bodies_count), source: "1st Water Bodies Census", infoSlug: "water_resources" },
          { metric: "OSM Canal Length", value: `${fmtOpt(v.osm_len_km_canal, 2)} km`, source: "OpenStreetMap Waterways", infoSlug: "water_resources" },
          { metric: "Well / Tubewell Irrigated", value: `${fmtOpt(v.well_irrig_area_ha, 2)} ha`, source: "Census 2011 Amenities", infoSlug: "water_resources" },
          { metric: "Canal Irrigated Area", value: `${fmtOpt(v.canal_area_ha, 2)} ha`, source: "Census 2011 Amenities", infoSlug: "water_resources" },
          { metric: "Tank & Other Irrigated", value: `${fmtOpt((v.tank_irrig_area_ha ?? 0) + (v.other_irrig_area_ha ?? 0), 2)} ha`, source: "Census 2011 Amenities", infoSlug: "water_resources" },
          { metric: "Total Irrigated (Census / MI-6)", value: `${fmtOpt(v.total_irrig_area_ha, 2)} ha / ${fmtOpt(v.mi6_net_irrig_area_ha, 2)} ha`, source: "Census 2011 / MI-6 2017-18", infoSlug: "water_resources" },
        ];
        const cols: Column<WaterRow>[] = [
          { key: "metric", label: "Water & Irrigation Indicator" },
          { key: "value", label: "Measured Value", numeric: true },
          { key: "source", label: "Primary Source", infoSlug: "water_resources" },
        ];

        return (
          <>
            <PageTitle infoSlug="total_area">Land Use &amp; Water Resources Inventory</PageTitle>
            <Badge kind="observed">
              CENSUS 2011 LAND DIRECTORY + JRC GSW 2024 / WBC-1 / MI-6 WATER DATA
            </Badge>
            {(v.is_town || v.flag_area_mismatch || v.flag_water_gt_census) && (
              <Alert kind="info">
                {v.is_town && <><b>Urban / Town Unit:</b> Net Sown &amp; Non-Agri village directory columns remain <i>No data</i>. </>}
                {v.flag_area_mismatch && <><b>Area QA Flag:</b> SHRUG boundary vs Census 2011 area differs by &gt;1.5×. </>}
                {v.water_confidence && <><b>Water Confidence:</b> {v.water_confidence}.</>}
              </Alert>
            )}
            <Grid cols={4}>
              <Stat label="Total Geographical Area" value={v.total_area_ha != null ? `${fmtOpt(v.total_area_ha, 2)} ha` : "No data"} infoSlug="total_area" />
              <Stat label="Agricultural Land (Net Sown)" value={v.agri_area_ha != null ? `${fmtOpt(v.agri_area_ha, 2)} ha` : "No data"} infoSlug="agricultural_area" />
              <Stat label="Built-up / Non-Agri Area" value={v.builtup_area_ha != null ? `${fmtOpt(v.builtup_area_ha, 2)} ha` : "No data"} infoSlug="builtup_area" />
              <Stat label="Surface Water Bodies (JRC)" value={v.total_water_area_ha != null ? `${fmtOpt(v.total_water_area_ha, 2)} ha` : "No data"} infoSlug="water_resources" />
            </Grid>
            <Grid cols={2}>
              <Card title={`Land Use Distribution (${v.village_name})`} infoSlug="agricultural_area">
                <DonutChart data={shown} colors={shown.map((d) => d.color)} decimals={2} />
              </Card>
              <Card title="Surface Water & Channel Breakdown (Hectares)" infoSlug="water_resources">
                <SimpleBarChart
                  data={water}
                  category="type"
                  series={[{ key: "area", name: "Area (ha)" }]}
                  rowColors={["#0288d1", "#0097a7", "#00acc1", "#26c6da", "#4dd0e1"]}
                  decimals={2}
                />
              </Card>
            </Grid>
            <Card title="Water Bodies, Canals & Minor Irrigation Details" infoSlug="water_resources">
              <DataTable rows={waterDetails} columns={cols} rowKey={(r) => r.metric} />
            </Card>
          </>
        );
      }}
    </WithVillage>
  );
}
