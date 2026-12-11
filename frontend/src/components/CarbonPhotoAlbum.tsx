"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft, ChevronRight, Flame, Images, Info, Leaf, MapPin, ShieldCheck, X, ZoomIn,
} from "lucide-react";

export type AlbumCategory = "causes" | "reduce" | "landscapes";

export interface AlbumPhoto {
  id: string;
  src: string;
  title: string;
  category: AlbumCategory;
  tag: string;
  shortNote: string;
  detailText: string;
  keyFact: string;
}

const PHOTOS: AlbumPhoto[] = [
  // ── 1_Causes_of_Emission ─────────────────────────────────────────────────
  {
    id: "c1",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/01_brick_kiln_smoke_emissions.jpg",
    title: "Brick Kiln Smoke Emissions",
    category: "causes",
    tag: "Peri-Urban Coal & PM2.5",
    shortNote: "Coal-fired traditional kilns around peri-urban clusters.",
    detailText: "This photograph captures active brick-kiln chimneys firing clay bricks with pulverized coal and biomass fuel around peri-urban settlements in Varanasi. Continuous high-temperature firing emits concentrated plumes of carbon dioxide (CO₂), black carbon (soot), sulfur oxides, and PM2.5 particulates.",
    keyFact: "Fixed-chimney kilns are major peri-urban combustion hotspots outside household inventories.",
  },
  {
    id: "c2",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/02_crop_residue_stubble_burning.jpg",
    title: "Crop Residue Stubble Burning",
    category: "causes",
    tag: "Post-Harvest Burning",
    shortNote: "Open paddy straw burning between harvest & rabi sowing.",
    detailText: "Shown here is open-field burning of leftover paddy straw after mechanical harvesting. Farmers clear fields quickly before wheat sowing, rapidly oxidizing biomass into CO₂, methane (CH₄), nitrous oxide (N₂O), and dense regional smog.",
    keyFact: "Burning 1 tonne of dry paddy straw releases ~1,460 kg CO₂ alongside severe black carbon aerosols.",
  },
  {
    id: "c3",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/03_livestock_cattle_grazing_methane.jpg",
    title: "Livestock Enteric Methane",
    category: "causes",
    tag: "Cattle & Buffalo CH₄",
    shortNote: "Ruminant grazing & enteric fermentation methane.",
    detailText: "Rural dairy cattle and buffaloes digest fibrous crop fodder through microbial fermentation inside their rumen. That biological process releases methane (CH₄, GWP-28), making livestock enteric emissions the single largest GHG contributor across most Varanasi villages.",
    keyFact: "Modelled factors: 980 kg CO₂e/hd/yr per dairy cow and 1,596 kg CO₂e/hd/yr per buffalo.",
  },
  {
    id: "c4",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/04_diesel_irrigation_pump.webp",
    title: "Diesel Irrigation Pumping",
    category: "causes",
    tag: "Fossil Fuel Agri",
    shortNote: "Portable diesel engine pumps groundwater for crops.",
    detailText: "Where grid supply is irregular or absent in distant fields, farmers rely on stationary diesel engine pumpsets for irrigation. Direct diesel combustion adds steady Scope-1 CO₂ emissions during both kharif dry spells and rabi watering.",
    keyFact: "Burning 1 litre of diesel emits ~2.68 kg CO₂ plus particulate exhaust.",
  },
  {
    id: "c5",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/05_traditional_firewood_chulha.jpg",
    title: "Traditional Firewood Chulha",
    category: "causes",
    tag: "Biomass Cooking",
    shortNote: "Open mud-stove wood combustion in village kitchens.",
    detailText: "Traditional three-stone or mud chulhas burn collected firewood at low thermal efficiency. Incomplete combustion releases both net CO₂e (1.747 kg/kg) and harmful indoor smoke containing carbon monoxide and black carbon.",
    keyFact: "Firewood remains a primary cooking energy emission driver in rural households.",
  },
  {
    id: "c6",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/06_coal_thermal_power_smokestacks.jpg",
    title: "Coal Thermal Grid Electricity",
    category: "causes",
    tag: "Scope-2 Grid Power",
    shortNote: "Coal-heavy thermal stations powering rural electricity.",
    detailText: "Although electricity consumed in village homes and tubewells appears clean at the meter, Uttar Pradesh's power mix relies heavily on regional coal-fired thermal plants whose smokestacks are pictured here.",
    keyFact: "Varanasi inventory applies a 0.820 kg CO₂e/kWh project assumption (official CEA Baseline v20 is 0.727).",
  },
  {
    id: "c7",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/07_flooded_rice_paddy_methane.jpg",
    title: "Flooded Rice Paddy Methane",
    category: "causes",
    tag: "Anaerobic Soil CH₄",
    shortNote: "Standing water triggers paddy field methane.",
    detailText: "Continuously flooded paddy soils block oxygen diffusion into the root zone. Anaerobic soil microbes break down organic matter and emit methane gas through rice stems directly into the atmosphere.",
    keyFact: "Alternate wetting and drying (AWD) irrigation can cut paddy CH₄ by 30–50%.",
  },
  {
    id: "c8",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/08_cow_dung_cakes_biomass_fuel.jpg",
    title: "Dung Cakes Biomass Fuel",
    category: "causes",
    tag: "Solid Biomass Fuel",
    shortNote: "Sun-dried cattle dung cakes stacked for burning.",
    detailText: "Hand-molded cattle and buffalo dung cakes are dried on walls and burned in rural hearths or slow-simmering milk pots. Burning dung wastes valuable nitrogen and organic carbon that could enrich soil or feed biogas digesters.",
    keyFact: "Diverting dung from chulhas to GOBARdhan biogas eliminates smoky indoor combustion.",
  },
  {
    id: "c9",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/09_chemical_urea_fertilizer_n2o.jpg",
    title: "Synthetic Urea & Soil N₂O",
    category: "causes",
    tag: "Nitrogen Emissions",
    shortNote: "Broadcast urea volatilizing as nitrous oxide.",
    detailText: "Over-application of synthetic nitrogen fertilizers such as prilled urea leads to microbial nitrification and denitrification in moist soils, releasing nitrous oxide (N₂O) — a greenhouse gas 273 times more potent than CO₂.",
    keyFact: "Combining compost/vermicompost with neem-coated urea reduces excess N₂O losses.",
  },
  {
    id: "c10",
    src: "/Varanasi_Carbon_Images/1_Causes_of_Emission/10_open_garbage_waste_burning.jpg",
    title: "Open Solid Waste Burning",
    category: "causes",
    tag: "Village Waste",
    shortNote: "Unsegregated refuse burned or dumped openly.",
    detailText: "Mixed village solid waste—plastics, packaging, and organic scraps—dumped along roadsides or burned in open heaps generates both anaerobic dump methane and toxic black smoke.",
    keyFact: "Inventory factor is 0.450 kg CO₂e per kg of municipal/rural solid waste.",
  },

  // ── 2_Reduce_and_Policy ──────────────────────────────────────────────────
  {
    id: "r1",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/01_solar_irrigation_pump_pm_kusum.webp",
    title: "Solar Irrigation Pump (PM-KUSUM)",
    category: "reduce",
    tag: "Clean Agri Energy",
    shortNote: "Photovoltaic array driving daytime farm water pumps.",
    detailText: "Under the PM-KUSUM scheme, standalone solar photovoltaic pumps replace diesel engines and grid-tied agricultural motors, supplying zero-emission irrigation water during sunny hours while cutting farmer fuel bills.",
    keyFact: "Displaces both Scope-1 diesel emissions and Scope-2 coal-grid demand.",
  },
  {
    id: "r2",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/02_village_biogas_gobardhan.jpg",
    title: "Village Biogas (GOBARdhan)",
    category: "reduce",
    tag: "Waste-to-Fuel",
    shortNote: "Anaerobic digesters turning cattle dung into cooking gas.",
    detailText: "Household and community GOBARdhan biogas plants ferment livestock dung anaerobically to capture clean methane fuel for cooking while producing nutrient-rich organic bio-slurry for local farms.",
    keyFact: "Simultaneously cuts firewood burning, indoor smoke, and open manure methane.",
  },
  {
    id: "r3",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/03_decentralized_rooftop_solar_village.png",
    title: "Rooftop Solar (PM Surya Ghar)",
    category: "reduce",
    tag: "Residential Solar PV",
    shortNote: "Village rooftops generating decentralized clean electricity.",
    detailText: "Installing small rooftop solar panels on rural homes directly offsets daytime coal-grid electricity consumption (0.820 kg CO₂e/kWh project assumption; CEA v20: 0.727) and lowers household utility bills.",
    keyFact: "Every 1,000 kWh of solar generation avoids ~820 kg CO₂e at the grid.",
  },
  {
    id: "r4",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/04_vermicomposting_organic_fertilizer.jpg",
    title: "Vermicomposting & Bio-Fertilizer",
    category: "reduce",
    tag: "Regenerative Soil",
    shortNote: "Earthworm beds converting farm waste into rich humus.",
    detailText: "Vermicomposting pits use earthworms to turn cow dung, kitchen peelings, and crop chaff into dark humus fertilizer, replacing synthetic urea and restoring soil organic carbon.",
    keyFact: "Lowers chemical N₂O runoff while strengthening crop drought resilience.",
  },
  {
    id: "r5",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/05_clean_lpg_cooking_pmuy.jpg",
    title: "Clean LPG Cooking (PMUY)",
    category: "reduce",
    tag: "Clean Kitchen Transition",
    shortNote: "Ujjwala LPG stoves replacing smoky wood chulhas.",
    detailText: "Pradhan Mantri Ujjwala Yojana (PMUY) expands clean LPG cylinder access to rural kitchens. Because LPG burns far cleaner and at higher efficiency than mud firewood stoves, black carbon and household smoke drop sharply.",
    keyFact: "Monitored monthly via PPAC refill series (2024–2026) across Varanasi villages.",
  },
  {
    id: "r6",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/06_organic_composting_pit_crm.png",
    title: "Organic Composting & CRM Pits",
    category: "reduce",
    tag: "Swachh Bharat (Grameen)",
    shortNote: "Panchayat aerobic pits decomposing village organics.",
    detailText: "Structured brick-walled composting pits keep biodegradable household waste aerated instead of letting it rot anaerobically in open dumps or get set on fire.",
    keyFact: "Stops open-dump methane and keeps village lanes cleaner.",
  },
  {
    id: "r7",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/07_community_afforestation_carbon_sinks.png",
    title: "Community Afforestation Sinks",
    category: "reduce",
    tag: "~22 kg CO₂ / tree / yr",
    shortNote: "Native tree plantation along panchayat & school lands.",
    detailText: "Community tree drives plant hardy native species along village boundaries, canals, and school grounds, actively sequestering atmospheric CO₂ in growing trunks, roots, and forest litter.",
    keyFact: "Each mature tree absorbs roughly 22 kg CO₂ per year as an active carbon sink.",
  },
  {
    id: "r8",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/08_solar_microgrid_village_electrification.jpg",
    title: "Village Solar Microgrids",
    category: "reduce",
    tag: "Community Renewables",
    shortNote: "Shared village solar arrays powering local enterprises.",
    detailText: "Village microgrids pool solar panels and battery storage to deliver steady daytime power to flour mills, cold rooms, shops, and clustered rural households without diesel backup generators.",
    keyFact: "Replaces noisy diesel gensets in small rural commercial clusters.",
  },
  {
    id: "r9",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/09_on_farm_biochar_soil_carbon.webp",
    title: "On-Farm Biochar Soil Carbon",
    category: "reduce",
    tag: "Negative Emissions",
    shortNote: "Low-oxygen pyrolysis locking straw carbon in soil.",
    detailText: "Instead of burning crop stalks in open air, portable pyrolysis kilns char biomass into stable carbon-rich biochar. Plowed into fields, biochar locks carbon away for centuries while retaining soil moisture.",
    keyFact: "Converts an acute smoke pollutant into long-term soil carbon sequestration.",
  },
  {
    id: "r10",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/10_agroforestry_sustainable_farming.jpg",
    title: "Agroforestry Bund Plantations",
    category: "reduce",
    tag: "Trees + Crops",
    shortNote: "Timber and fruit trees lining irrigated crop plots.",
    detailText: "Planting fast-growing agroforestry species on field bunds lets farmers harvest timber, fodder, and shade while storing substantial above- and below-ground carbon alongside seasonal grain crops.",
    keyFact: "Delivers dual farm income and steady carbon sink gains.",
  },
  {
    id: "r11",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/11_electric_tractor_clean_farming.jpg",
    title: "Electric Farm Mechanization",
    category: "reduce",
    tag: "Zero Diesel Exhaust",
    shortNote: "Battery-electric tractor tilling farmland cleanly.",
    detailText: "Emerging electric tractors and tillers replace heavy diesel farm machinery for tilling, spraying, and local haulage—eliminating on-field tailpipe emissions when charged from rural solar power.",
    keyFact: "Cuts rural agricultural diesel fuel dependence and maintenance costs.",
  },
  {
    id: "r12",
    src: "/Varanasi_Carbon_Images/2_Reduce_and_Policy/12_e_rickshaw_rural_clean_transport.webp",
    title: "E-Mobility & E-Rickshaws",
    category: "reduce",
    tag: "Clean Rural Transit",
    shortNote: "Battery e-rickshaws connecting villages to markets.",
    detailText: "Electric three-wheelers and two-wheelers carry passengers and produce between Varanasi villages and block markets with zero tailpipe petrol combustion (saving 2.310 kg CO₂e per litre of petrol).",
    keyFact: "Rapidly displacing petrol two-wheelers on short rural commuter corridors.",
  },

  // ── Hero_Backgrounds ─────────────────────────────────────────────────────
  {
    id: "h1",
    src: "/Varanasi_Carbon_Images/Hero_Backgrounds/hero_01_rural_village_green_fields.jpg",
    title: "Green Cropland & Village Edge",
    category: "landscapes",
    tag: "Varanasi Countryside",
    shortNote: "Irrigated fields surrounding compact rural settlement clusters.",
    detailText: "An aerial perspective showing how compact rural abadi settlements sit surrounded by fertile green agricultural plots—mirroring the exact spatial split modeled in the dashboard's Built-up vs. Cropland layers.",
    keyFact: "Illustrates typical Varanasi block land-cover balance.",
  },
  {
    id: "h2",
    src: "/Varanasi_Carbon_Images/Hero_Backgrounds/hero_02_varanasi_ganga_aerial.jpg",
    title: "Varanasi Ganga Basin Aerial",
    category: "landscapes",
    tag: "District Basin View",
    shortNote: "Wide Ganga river bend & surrounding settlement belt.",
    detailText: "A high-altitude panorama of the Ganga river curving beside Varanasi's rural and peri-urban belt, encompassing the 1,334 villages and towns indexed across all 8 district blocks.",
    keyFact: "Covers Varanasi District across Sadar and Pindra sub-districts.",
  },
  {
    id: "h3",
    src: "/Varanasi_Carbon_Images/Hero_Backgrounds/hero_03_uttar_pradesh_village_farmland.jpg",
    title: "Uttar Pradesh Agrarian Mosaic",
    category: "landscapes",
    tag: "Cadastral Parcel Grid",
    shortNote: "Patchwork of smallholder fields tracked at khasra scale.",
    detailText: "Patchwork crop plots across eastern Uttar Pradesh correspond directly to cadastral khasra parcel polygons used inside Carbon Lab 3D to assign land cover and spatial emissions.",
    keyFact: "Parcel boundaries enable house, pasture, and tree placement in 3D.",
  },
  {
    id: "h4",
    src: "/Varanasi_Carbon_Images/Hero_Backgrounds/hero_04_varanasi_riverside_agriculture.jpg",
    title: "Riverside Surface Water & Farms",
    category: "landscapes",
    tag: "Water & Irrigation",
    shortNote: "River channels, bunds, and lush riparian croplands.",
    detailText: "Fertile riverside farmland sustained by ponds, canals, and Ganga tributaries, tracked in the dashboard's Water Resources inventory using JRC Surface Water and Census MI-6 data.",
    keyFact: "Links surface water availability directly with agricultural livelihoods.",
  },
];

type AlbumFilter = "all" | AlbumCategory;

const TABS: { key: AlbumFilter; label: string; count: number }[] = [
  { key: "all", label: "All Albums", count: PHOTOS.length },
  { key: "causes", label: "Causes of Emission", count: PHOTOS.filter((p) => p.category === "causes").length },
  { key: "reduce", label: "Reduce & Policy", count: PHOTOS.filter((p) => p.category === "reduce").length },
  { key: "landscapes", label: "Landscapes", count: PHOTOS.filter((p) => p.category === "landscapes").length },
];

export default function CarbonPhotoAlbum() {
  const [filter, setFilter] = useState<AlbumFilter>("all");
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [infoPhoto, setInfoPhoto] = useState<AlbumPhoto | null>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const visible = useMemo(
    () => (filter === "all" ? PHOTOS : PHOTOS.filter((p) => p.category === filter)),
    [filter],
  );

  const activePhoto = lightboxIdx !== null ? visible[lightboxIdx] : null;

  useEffect(() => {
    if (railRef.current) railRef.current.scrollTo({ left: 0, behavior: "smooth" });
  }, [filter]);

  useEffect(() => {
    if (lightboxIdx === null && !infoPhoto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIdx(null);
        setInfoPhoto(null);
      } else if (lightboxIdx !== null && e.key === "ArrowRight") {
        setLightboxIdx((i) => (i === null ? 0 : (i + 1) % visible.length));
      } else if (lightboxIdx !== null && e.key === "ArrowLeft") {
        setLightboxIdx((i) => (i === null ? 0 : (i - 1 + visible.length) % visible.length));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIdx, infoPhoto, visible.length]);

  const scrollRail = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(280, Math.round(el.clientWidth * 0.78)), behavior: "smooth" });
  };

  const catIcon = (c: AlbumCategory) =>
    c === "causes" ? <Flame size={11} /> : c === "reduce" ? <ShieldCheck size={11} /> : <MapPin size={11} />;
  const catLabel = (c: AlbumCategory) =>
    c === "causes" ? "Emission Cause" : c === "reduce" ? "Reduce & Policy" : "Varanasi Field";

  return (
    <section className="wb-album-section" id="album" aria-label="Varanasi Carbon Field Photo Album">
      <div className="wb-album-shell">
        <div className="wb-album-head">
          <div>
            <span className="wb-eyebrow">04 · VISUAL CARBON ATLAS</span>
            <h2 className="wb-title info-label-row">
              <Images size={19} style={{ color: "#4ade80" }} />
              <span>Causes, Reduction Strategies &amp; Policy Album</span>
            </h2>
            <p className="wb-sub">
              Scroll across the album or filter by topic — click any photo to enlarge, or tap <b>(i)</b> to read what the image shows.
            </p>
          </div>

          <div className="wb-album-controls">
            <div className="wb-album-tabs" role="tablist" aria-label="Filter photo album">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === t.key}
                  className={`wb-album-tab ${filter === t.key ? "active" : ""}`}
                  onClick={() => { setFilter(t.key); setLightboxIdx(null); }}
                >
                  {t.key === "causes" && <Flame size={13} />}
                  {t.key === "reduce" && <Leaf size={13} />}
                  {t.key === "landscapes" && <MapPin size={13} />}
                  <span>{t.label}</span>
                  <small>{t.count}</small>
                </button>
              ))}
            </div>
            <div className="wb-album-arrows">
              <button type="button" className="wb-album-arrow" onClick={() => scrollRail(-1)} aria-label="Scroll album left" title="Previous">
                <ChevronLeft size={16} />
              </button>
              <button type="button" className="wb-album-arrow" onClick={() => scrollRail(1)} aria-label="Scroll album right" title="Next">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Single horizontal scrollable album strip */}
        <div className="wb-album-rail" ref={railRef}>
          {visible.map((p, idx) => (
            <article key={p.id} className={`wb-album-card cat-${p.category}`}>
              <button
                type="button"
                className="wb-album-thumb"
                onClick={() => setLightboxIdx(idx)}
                aria-label={`View ${p.title}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={p.title} loading="lazy" />
                <span className={`wb-album-pill cat-${p.category}`}>
                  {catIcon(p.category)} {catLabel(p.category)}
                </span>
                <span className="wb-album-zoom" aria-hidden="true">
                  <ZoomIn size={14} />
                </span>
              </button>

              <div className="wb-album-body">
                <div className="wb-album-tag-row">
                  <span className="wb-album-tag">{p.tag}</span>
                  <button
                    type="button"
                    className="wb-photo-info-btn"
                    onClick={() => setInfoPhoto(p)}
                    title={`About this image: ${p.title}`}
                    aria-label={`Image details for ${p.title}`}
                  >
                    <Info size={13} />
                  </button>
                </div>
                <h3>{p.title}</h3>
                <p>{p.shortNote}</p>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Per-photo (i) explanation modal */}
      {infoPhoto && (
        <div
          className="wb-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${infoPhoto.title} explanation`}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setInfoPhoto(null); }}
        >
          <div className="wb-photo-info-modal">
            <button
              type="button"
              className="wb-lightbox-close"
              onClick={() => setInfoPhoto(null)}
              aria-label="Close image details"
            >
              <X size={17} />
            </button>
            <div className="wb-photo-info-head">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={infoPhoto.src} alt={infoPhoto.title} />
              <div>
                <span className={`wb-album-pill cat-${infoPhoto.category}`}>
                  {catIcon(infoPhoto.category)} {catLabel(infoPhoto.category)}
                </span>
                <div className="wb-lightbox-tag" style={{ marginTop: 6 }}>{infoPhoto.tag}</div>
                <h3>{infoPhoto.title}</h3>
              </div>
            </div>
            <div className="wb-photo-info-body">
              <span className="wb-eyebrow">What This Image Shows</span>
              <p>{infoPhoto.detailText}</p>
              <div className="wb-photo-fact">
                <b>Key Dashboard Fact:</b> {infoPhoto.keyFact}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-photo Lightbox Viewer */}
      {activePhoto && lightboxIdx !== null && (
        <div
          className="wb-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setLightboxIdx(null); }}
        >
          <div className="wb-lightbox">
            <button
              type="button"
              className="wb-lightbox-close"
              onClick={() => setLightboxIdx(null)}
              aria-label="Close album viewer"
            >
              <X size={18} />
            </button>

            <div className="wb-lightbox-media">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={activePhoto.src} alt={activePhoto.title} />
              <button
                type="button"
                className="wb-lightbox-nav prev"
                onClick={() => setLightboxIdx((lightboxIdx - 1 + visible.length) % visible.length)}
                aria-label="Previous photo"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                className="wb-lightbox-nav next"
                onClick={() => setLightboxIdx((lightboxIdx + 1) % visible.length)}
                aria-label="Next photo"
              >
                <ChevronRight size={22} />
              </button>
            </div>

            <div className="wb-lightbox-info">
              <div className="wb-lightbox-meta">
                <span className={`wb-album-pill cat-${activePhoto.category}`}>
                  {catIcon(activePhoto.category)} {catLabel(activePhoto.category)}
                </span>
                <span className="wb-lightbox-tag">{activePhoto.tag}</span>
                <span className="wb-lightbox-count">{lightboxIdx + 1} / {visible.length}</span>
              </div>
              <h3>{activePhoto.title}</h3>
              <p>{activePhoto.detailText}</p>
              <div className="wb-photo-fact">
                <b>Key Fact:</b> {activePhoto.keyFact}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
