export interface MethodologyInfo {
  slug: string;
  domain: string;
  title: string;
  pdf_filename: string;
  pdf_relpath?: string;
  pdf_url: string;
  summary: string;
  formula: string;
  sources: string;
  coverage: string;
  limitations: string;
  status_badge: string;
}

/** Fallback methodology catalog matching the 13 domain PDFs in media/data/ORIGI. */
export const METHODOLOGIES: MethodologyInfo[] = [
  {
    slug: "demography",
    domain: "Demography",
    title: "Residents: Population & Households Methodology",
    pdf_filename: "Residents_Methodology_for_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/demography/pdf",
    status_badge: "ESTIMATE (projected from Census 2011)",
    summary:
      "2023 holds the unmodified Census 2011 baseline (2,079,790 rural residents / 306,978 rural households; 2,407,538 residents / 357,755 households across 1,330 filled rows). 2024–2026 are modelled estimates projected from Census 2011 using the official UP rural compound growth rate.",
    formula:
      "P_year = round( P_2011 × (1 + r)^(year - 2011) ), where r = (183,465 / 155,317)^(1/15) - 1 = 1.1166%/yr (n = 13, 14, 15).",
    sources:
      "Census of India 2011 PCA & DCHB Varanasi; LGD code crosswalk; MoHFW Technical Group on Population Projections 2011-2036 (Tables 8-9).",
    coverage:
      "1,330 / 1,334 rows filled (1,295 rural villages incl. 37 zero-pop + 34 Census Towns + 1 industrial township). 4 statutory towns blank (not zero).",
    limitations:
      "Uses one state-wide rural UP rate (1.1166%/yr); Sadar urban growth is understated; constant 2011 household size assumed; 2011 boundaries predating 2020 municipal expansion.",
  },
  {
    slug: "total_area",
    domain: "Land & Water",
    title: "Total Geographical Area Methodology",
    pdf_filename: "Total_Area_Methodology_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/total_area/pdf",
    status_badge: "MEASURED (Census 2011)",
    summary:
      "Total geographical area inside each village or town boundary in hectares (1 ha = 10,000 m²). All values are published Census 2011 figures (DCHB Village Directory for 1,295 villages; DCHB Part B town areas in sq km × 100 for 39 towns).",
    formula: "Villages: Census 2011 Village Directory 'Total Geographical Area (ha)'. Towns: DCHB Part B area (sq km) × 100.",
    sources: "Census 2011 DCHB Varanasi Village Directory (ref. yr 2009) & Part B Town PCA; LGD block mapping; SHRUG v2 polygons (cross-check only).",
    coverage:
      "1,334 / 1,334 units matched (1,295 rural villages = 141,696.89 ha; 34 Census Towns = 6,834 ha; 5 statutory towns = 9,544 ha; total = 158,074.89 ha).",
    limitations:
      "Census 2011 reference year (~2009); district Census sum (1,580.75 sq km) exceeds official district area (1,535 sq km) by 45.75 sq km; repeated identically across 2024–2026.",
  },
  {
    slug: "agricultural_area",
    domain: "Land & Water",
    title: "Agricultural Area (Net Sown Area) Methodology",
    pdf_filename: "Agricultural_Area_Methodology_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/agricultural_area/pdf",
    status_badge: "MEASURED (Census 2011 ref. 2009)",
    summary:
      "Official Census 2011 Village Directory 'Net Area Sown (in Hectares)' (reference year 2009): land actually cropped in the year, counted once even if double/triple cropped. Nothing is estimated or interpolated.",
    formula: "Direct copy of Census 2011 Village Directory 'Net Area Sown (ha)' matched by 6-digit Census 2011 village_code.",
    sources: "Census of India 2011, DCHB Part A Village Directory (Uttar Pradesh, District 197, ref. yr 2009).",
    coverage: "1,295 / 1,334 rural villages (100,520.40 ha total). All 39 Sadar urban/town units remain blank (not zero).",
    limitations:
      "Refers to 2009 land records; urban farmland conversion since 2009 (especially near Kashi Vidyapeeth, Chiraigaon, Arajiline) is not reflected; 152 code/name mismatches follow code.",
  },
  {
    slug: "builtup_area",
    domain: "Land & Water",
    title: "Built-up / Non-Agricultural Area Methodology",
    pdf_filename: "Builtup_Area_Methodology_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/builtup_area/pdf",
    status_badge: "MEASURED PROXY (Census 2011 ref. 2009)",
    summary:
      "Uses Census 2011 Village Directory 'Area under Non-Agricultural Uses' (ref. yr ~2009) as the built-up proxy so that land-use classes add up cleanly to total village area without exceeding 100%.",
    formula: "Direct copy of Census 2011 Village Directory 'Area under Non-Agricultural Uses (ha)', matched by village_code.",
    sources: "Census 2011 Village Directory (primary shipped value); cross-checked against Bhuvan SISDP-II, ESA WorldCover 2021, GHSL, Google Open Buildings v3, Esri LULC.",
    coverage: "1,295 / 1,334 rural villages (16,034.31 ha total); 195 villages report 0 ha; 39 urban/town units remain blank.",
    limitations: "Broader proxy than settlements alone (includes roads, canals, railways, non-farm uses); 2009 reference year; 195 reported zeros likely include revenue reporting gaps.",
  },
  {
    slug: "water_resources",
    domain: "Land & Water",
    title: "Water Bodies & Irrigation Methodology",
    pdf_filename: "Water_Methodology_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/water_resources/pdf",
    status_badge: "ESTIMATED (Satellite 2024) + MEASURED (Census/WBC/MI-6)",
    summary:
      "Surface water area (total_water_area_ha = 4,016.48 ha) comes from JRC Global Surface Water v1.5 Seasonality 2024 (permanent + seasonal water, raw ha). Companion columns include WBC-1 (2017-18) water-body counts, Census 2011 irrigation by source (85,640 ha), and MI-6 (2017-18) net irrigated area.",
    formula:
      "total_water_area_ha = JRC GSW v1.5 Seasonality 2024 (values 1-12) pixels inside SHRUG Census 2011 village polygon; pond_area_ha uses WBC-1 where available else JRC >=3 months outside OSM channel masks.",
    sources:
      "JRC Global Surface Water v1.5 (2024, Pekel et al. 2016); Census 2011 Village Amenities (ref. 2009); 1st Water Bodies Census (2017-18); 6th Minor Irrigation Census (2017-18); OpenStreetMap waterways.",
    coverage: "total_water_area_ha: 1,333 / 1,334 (Karaundi 645608 blank: no boundary polygon); Census irrigation: 1,294–1,295; MI-6: 1,031; WBC-1 counts: 669.",
    limitations:
      "30 m Landsat pixel (~0.07 ha) misses small ponds <0.3 ha or vegetation-covered ponds; mixes 2009 (Census), 2017-18 (WBC/MI-6) and 2024 (JRC) eras; 475 places have >1.5x polygon vs Census area mismatch.",
  },
  {
    slug: "electricity",
    domain: "Energy",
    title: "Residential Electricity Consumption & CO2 Methodology",
    pdf_filename: "Electricity_Methodology_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/electricity/pdf",
    status_badge: "ESTIMATE (REDI residential proxy)",
    summary:
      "Every electricity figure is a modelled residential proxy (no measured PuVVNL feeder/billing data per village was available). Central case uses 62 kWh/household/month (REDI 2018 eastern UP rural grid-user mean) × projected households × 1.00 connection rate.",
    formula:
      "electricity_monthly_kwh = HH_year × 1.00 × 62 (Low = 35.3 UPERC lifeline; High = 92.0 ACCESS-scaled). CO2 = kWh × 12 × 0.82 / 1000 (CEA v20 sensitivity = 0.727).",
    sources:
      "Census 2011 HH baseline + TGPP 1.1166%/yr growth; REDI 2018 microdata (Azamgarh/Mirzapur, n=398); UPERC FY2026-27 Tariff Order (low); ACCESS 2018 (high); CEA CO2 Baseline v20 (0.727) vs dashboard factor (0.82).",
    coverage:
      "1,258 / 1,334 rural inhabited villages (21.99 / 22.23 / 22.48 million kWh/month in 2024 / 2025 / 2026). 37 uninhabited villages + 39 Sadar rows blank.",
    limitations:
      "Residential homes only (excludes irrigation pumps, shops, street lights); 1.00 connection rate vs ACCESS 88.1%; fixed 2018 K across seasons/years; 0.82 is a project assumption (CEA v20 is 0.727, ~11.3% lower).",
  },
  {
    slug: "lpg",
    domain: "Energy",
    title: "Household LPG Consumption & CO2e Methodology",
    pdf_filename: "lpg_methodology_dashboard.pdf",
    pdf_url: "/api/references/methodologies/lpg/pdf",
    status_badge: "ESTIMATE (PPAC & Census 2011 weighted)",
    summary:
      "Estimates rural village LPG consumption from Census 2011 household counts and HH-14 LPG/PNG fuel shares blended with UP state-level all-customer and PMUY refill rates from PPAC & Lok Sabha data. CY2024 and CY2025 blend FY workbooks (3/12 + 9/12); 2026 covers Jan–Oct only.",
    formula:
      "FY kg/mo = HH_2011 × [share_LPG × UP_all_rate + (1 - share_LPG) × UP_PMUY_rate]; CY2024 = 0.25×FY23-24 + 0.75×FY24-25; CY2025 = 0.25×FY24-25 + 0.75×FY25-26; 2026 Apr–Oct scaled by all-India PPAC Table 15 sales. CO2e = kg × months × 2.984 / 1000.",
    sources:
      "Census 2011 DCHB & HH-14; PPAC LPG Profile Reports (FY2023-24 to FY2025-26) & Monthly Snapshots (Table 15, Apr–Oct 2026); Lok Sabha UQ 3085 (PMUY refills).",
    coverage:
      "1,258 / 1,334 rural villages (2 imputed from Harahua block mean). 37 uninhabited + 39 Sadar rows blank. 2026 covers 10 months (Jan–Oct = 17,812.72 t LPG; Nov–Dec omitted).",
    limitations:
      "Uses 2011 households (unprojected) and assumes 100% LPG connection; UP state averages rather than Varanasi distributor sales; 2026 Apr–Oct uses all-India scaler; 2.984 factor inherited from dashboard brief.",
  },
  {
    slug: "firewood",
    domain: "Energy",
    title: "Firewood & Biomass Burning Methodology",
    pdf_filename: "firewood_method_dashboard.pdf",
    pdf_url: "/api/references/methodologies/firewood/pdf",
    status_badge: "ESTIMATE (HCES 2023-24 & Census 2011)",
    summary:
      "Estimates village firewood burned per 30-day month using projected households, Census 2011 village firewood main-fuel share adjusted by the 2011-to-2023-24 rural UP decline factor (0.8951), 2011 household size, and HCES 2023-24 rural UP user consumption (13.0599 kg/person/30 days).",
    formula:
      "kg/month = HH_year × min(pct2011 × 0.8951, 100)/100 × avg_hh_size_2011 × 13.0599 (Low = 7.6004 Varanasi rural; High = 18.918). Annual CO2e = kg × 1.747 × 12 / 1000.",
    sources:
      "MoSPI HCES 2023-24 unit-level microdata (item 331, n=19,663 UP rural HH); Census 2011 PCA, HL-10 & HH-14; Residents projected HH (1.1166%/yr); dashboard factor 1.747 kg CO2e/kg.",
    coverage:
      "1,256 / 1,334 rural villages (9,139.9 / 9,242.4 / 9,345.6 t/month in 2024 / 2025 / 2026). 78 blank (39 Sadar, 37 uninhabited, 2 missing HH-14: Maghaipur 208796 & Dhanespatti 208801).",
    limitations:
      "No weighed village firewood surveys; UP-wide HCES rate & share factor applied uniformly (Varanasi HCES subsample implies lower 0.594 ratio); omits secondary firewood stacking, dung cake, and crop residue; 1.747 is a project assumption.",
  },
  {
    slug: "transport",
    domain: "Transport",
    title: "Motorbikes & Petrol Transport Methodology",
    pdf_filename: "petrol_methodology_dashboard.pdf",
    pdf_url: "/api/references/methodologies/transport/pdf",
    status_badge: "ESTIMATE (NFHS-5 & VAHAN RTO UP65; 2026 Provisional)",
    summary:
      "Models petrol two-wheeler stock from Census 2011 HH-14 ownership scaled up to 2019–21 using NFHS-5 UP rural/urban multipliers (3.12 / 2.10), then scaled to 2023–2026 using 15-year active petrol 2W registrations at Varanasi RTO (UP65) on VAHAN, capped at projected households.",
    formula:
      "Bikes_Y = round(min(HH_2011 × share_2W_2011 × U_NFHS × S_VAHAN_Y, HH_Y)); petrol_monthly_litres = round(Bikes_Y × 12.09); transport_co2e_t_yr = petrol × 12 × 2.31 / 1000.",
    sources:
      "Census 2011 HH-14 & DCHB; NFHS-5 UP report (rural 47.6%, urban 61.3%); VAHAN Varanasi RTO (UP65) petrol/E20 2W registrations (2026 YTD to 23 Nov scaled via 2025 seasonality); Goel et al. 2015 (7,255 km/yr, 50 km/L = 12.09 L/mo); IPCC factor 2.31 kg CO2e/L.",
    coverage: "1,293 / 1,334 rows (1,256 rural villages + 37 towns). 41 blank (35 uninhabited, 2 missing HH-14, 2 zero-pop HH-14, 2 statutory towns).",
    limitations:
      "Assumes max 1 bike per household (undercounts multi-bike HH); district-wide VAHAN growth applied uniformly to villages; excludes cars/trucks/tractors/diesel; 2026 is provisional (scaled from 23 Nov YTD).",
  },
  {
    slug: "solid_waste",
    domain: "Solid Waste",
    title: "Rural Solid Waste Generation & CO2e Methodology",
    pdf_filename: "Solid_Waste_Dashboard_Method.pdf",
    pdf_url: "/api/references/methodologies/solid_waste/pdf",
    status_badge: "ESTIMATE (SBM-G 0.08 kg/person/day)",
    summary:
      "Modelled household-type solid waste generation (not RRC collected weight) computed as projected rural population × 0.08 kg/person/day × 365/12 days/month, converted to CO2e proxy at 0.45 kg CO2e/kg.",
    formula: "waste_monthly_kg = P_year × 0.08 × (365 / 12); waste_co2e_t_yr = waste_monthly_kg × 12 × 0.45 / 1000.",
    sources:
      "Residents projected population (Census 2011 PCA + TGPP 1.1166%/yr); DDWS SBM-G ODF Plus Biodegradable Waste Management Manual 2021 §2.2 (0.08 kg/capita/day; cross-checked vs Lucknow 0.080 & Gorakhpur 0.084 kg/day).",
    coverage: "1,295 / 1,334 rural villages (incl. 37 zero-population villages = 0). All 39 Sadar urban/town rows blank.",
    limitations:
      "No weighed village waste data in 2024–2026; generic 0.08 rate ignores income/village-size differences (Haridwar analogue = 0.16); excludes ~80 villages merged into municipal limits around 2020; 0.45 CO2e is a dashboard proxy.",
  },
  {
    slug: "cattle_buffalo",
    domain: "Livestock",
    title: "Cattle & Buffalo Head Count Methodology",
    pdf_filename: "Cattle_Methodology_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/cattle_buffalo/pdf",
    status_badge: "2019 OFFICIAL (DAHD) / 2024–2026 CAGR ESTIMATES",
    summary:
      "2019 counts are official DAHD 20th Livestock Census village head counts (all ages, both sexes). 2024–2026 are forward projections from 2019 using each block's official UP SPIDER Table 29 2012–2019 CAGR (district CAGR for Sadar). Blank means unmatched, not zero.",
    formula:
      "value_Y = round_half_up( heads_2019 × (1 + r_block)^(Y - 2019) ), where r_block = (Table29_2019 / Table29_2012)^(1/7) - 1. Carbon model applies IPCC 980 kg CO2e/cow/yr and 1,596 kg CO2e/buffalo/yr.",
    sources:
      "DAHD 20th Livestock Census (2019) village/ward XLSX (Internet Archive); UP DES SPIDER Table 29 (2007, 2012, 2019 block & district totals); Census 2011 village crosswalk; IPCC 2006 Vol 4.",
    coverage: "1,113 / 1,334 rows matched (1,108 exact Census 2011 name crosswalk + 5 audited). 221 rows remain blank (no DAHD village codes).",
    limitations:
      "DAHD file lacks village codes (363 name/label differences & 174 tehsil mismatches flagged); matched village sums do not reconcile to Table 29 block totals; 21st Livestock Census Varanasi results not yet published; assumes 2012–2019 trends continue.",
  },
  {
    slug: "goats",
    domain: "Livestock",
    title: "Goat Population Methodology",
    pdf_filename: "Goats_Methodology_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/goats/pdf",
    status_badge: "2019 OFFICIAL (DAHD) / 2024–2026 CAGR ESTIMATES",
    summary:
      "2019 counts come from DAHD 20th Livestock Census village/ward records (via ARTPARK/IISc dataset 0041). 2024–2026 project each matched village using the 2012–2019 district goat CAGR (-3.695984%/yr: 162,090 in 2012 to 124,528 in 2019).",
    formula:
      "goats_Y = round_half_up( goats_2019 × (1 + r)^(Y - 2019) ), r = (124,528 / 162,090)^(1/7) - 1 = -3.696%/yr (multipliers: 2024=0.8284, 2025=0.7977, 2026=0.7683). CO2e = goats × 145.6 / 1000.",
    sources:
      "DAHD 20th Livestock Census (ARTPARK/IISc dataset 0041 & DAHD district table); Arth Ganga District Varanasi report Table 18 (1997–2019); Census 2011 PCA.",
    coverage: "1,103 / 1,334 dashboard rows filled (89,386 goats in 2019, incl. 230 real zeros). 231 rows blank (81 DAHD villages with 12,931 goats could not be uniquely coded).",
    limitations:
      "2024–2026 apply one constant district rate (2012 was a peak; 2007–2019 trend is positive +1.39%/yr); name-based linkage within tehsil; 231 blank rows make sums lower bounds.",
  },
  {
    slug: "sheep",
    domain: "Livestock",
    title: "Sheep Population Methodology",
    pdf_filename: "Sheep_Methodology_Dashboard.pdf",
    pdf_url: "/api/references/methodologies/sheep/pdf",
    status_badge: "2019 OFFICIAL (DAHD) / 2023–2026 CAGR ESTIMATES",
    summary:
      "2019 counts come from DAHD 20th Livestock Census (9,602 rural + 63 urban = 9,665 district). 2023–2026 project matched villages using the 2012–2019 district sheep CAGR (-6.998512%/yr: 16,061 in 2012 to 9,665 in 2019).",
    formula:
      "sheep_Y = round_half_up( sheep_2019 × (1 + r)^(Y - 2019) ), r = (9,665 / 16,061)^(1/7) - 1 = -6.9985%/yr (multipliers: 2023=0.7481, 2024=0.6957, 2025=0.6470, 2026=0.6018). CO2e = sheep × 145.6 / 1000.",
    sources: "DAHD 20th Livestock Census XLSX (Internet Archive) & district sheep table; Arth Ganga District Varanasi report Table 18; Census 2011 PCA.",
    coverage: "852 / 1,334 villages matched (84 positive, 768 zeros; 6,471 of 9,602 rural sheep in 2019). 482 rows blank (unmatched/ambiguous).",
    limitations:
      "482 blank rows mean village sums are partial lower bounds (~67% of rural 2019 sheep); constant negative CAGR from 2012–2019; 210 provisional spelling/town matches.",
  },
];

export const FALLBACK_METHODOLOGY_MAP: Record<string, MethodologyInfo> = Object.fromEntries(
  METHODOLOGIES.map((m) => [m.slug, m])
);

export const CARBON_COMPOSITE_METHODOLOGY: MethodologyInfo = {
  slug: "carbon_inventory",
  domain: "Carbon Inventory",
  title: "Varanasi Multi-Year Carbon Emission Accounting (IPCC 2006 Tier-1)",
  pdf_filename: "Electricity_Methodology_Dashboard.pdf",
  pdf_url: "/api/references/methodologies/electricity/pdf",
  status_badge: "IPCC 2006 TIER-1 + MULTI-YEAR (2024–2026)",
  summary:
    "Sums annual CO2e across 8 sources: LPG cooking (2.984 kg/kg), Biomass firewood (1.747 kg/kg), Grid electricity (0.820 kg/kWh primary, CEA 0.727 baseline check), Petrol 2W transport (2.310 kg/L), Solid waste (0.450 kg/kg), Dairy cattle (980 kg/hd/yr), Indian buffalo (1,596 kg/hd/yr), and Goats & Sheep (145.6 kg/hd/yr). Year 2025 is the default complete 12-month inventory; 2026 LPG covers Jan–Oct (10 months).",
  formula:
    "Total (t CO2e/yr) = [LPG_mo × M × 2.984 + Firewood_mo × 12 × 1.747 + Elec_mo × 12 × 0.820 + Petrol_mo × 12 × 2.310 + Waste_mo × 12 × 0.450 + Cattle × 980 + Buffalo × 1596 + (Goats + Sheep) × 145.6] / 1000, where M = 12 (2024/2025) or 10 (2026).",
  sources:
    "All 13 dataset methodology PDFs (Census 2011, MoHFW TGPP, PPAC, HCES 2023-24, REDI/CEA v20, NFHS-5/VAHAN, SBM-G, DAHD 20th Livestock Census) + IPCC 2006 Guidelines Vol 2/4/5 (GWP CH4 = 28).",
  coverage:
    "1,334 Varanasi villages/towns indexed across 2024, 2025, and 2026. Blank/NULL source values remain NULL and are omitted rather than coerced to zero.",
  limitations:
    "Combines direct physical energy/fuel factors with CH4 GWP-28 livestock & waste estimates; excludes diesel pumps, tractors, dung cakes, and synthetic fertilisers.",
};
