import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = { title: "Data & Disclaimer · Village Carbon Dashboard" };

export default function DisclaimerPage() {
  return (
    <LegalPage title="Data Sources & Disclaimer" updated="4 November 2026">
      <h2>How emissions are estimated</h2>
      <p>
        Village emissions follow the IPCC 2006 Tier-1 approach: modelled activity estimates from secondary data
        (Census 2011, Livestock Census 2019, and administrative sources for LPG, firewood, electricity, petrol, solid
        waste and livestock) multiplied by standard emission factors, with grid electricity using a 0.820 kg CO₂/kWh
        project assumption (official CEA CO₂ Baseline Database v20 is 0.727). Monthly estimates are scaled to a year.
        Factors are listed on the{" "}
        <Link href="/settings">Methodology</Link> page.
      </p>

      <h2>Data sources</h2>
      <ul>
        <li>Secondary datasets (Census 2011, DAHD 20th Livestock Census 2019), Excel imports, and supervisor updates after approval.</li>
        <li>Census 2011 village boundaries (Survey of India).</li>
        <li>A land-use / land-cover (LULC) raster, used to place emissions within villages.</li>
        <li>Base maps from OpenStreetMap and Esri.</li>
      </ul>

      <h2>Limitations</h2>
      <ul>
        <li>Baseline activity figures are modelled monthly averages rather than primary field surveys; seasonal changes are not captured, and missing entries count as zero.</li>
        <li>Tier-1 factors are generic defaults, not measurements for Varanasi.</li>
        <li>Some sources are not yet included (for example dung cakes, crop-residue burning, diesel pumps and fertiliser), so totals are likely underestimates.</li>
        <li>Emission maps show where emissions are attributed by land cover, not measured concentrations. Villages outside the LULC coverage are spread evenly.</li>
        <li>3D village views, house positions and Carbon Lab scenarios are illustrative.</li>
      </ul>

      <h2>Disclaimer</h2>
      <p>
        The dashboard is a research product. Its figures are estimates intended to support understanding and planning, not
        official statistics or regulatory reporting. Check important decisions against primary sources.
      </p>
    </LegalPage>
  );
}
