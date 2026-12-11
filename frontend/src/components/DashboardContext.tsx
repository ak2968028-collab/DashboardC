"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_YEAR, fetchCensusVillage, useCensusVillages, useDistrictCensusVillages, useDistricts, useStates,
  useSubdistricts, useVillage, useVillages, useYears,
} from "@/lib/api";
import type { District, State, Subdistrict, Village, VillageDetails } from "@/lib/types";

/** "All blocks" option of the home page's own block filter. */
export const ALL_BLOCKS = "All Blocks";

// Census 2011 codes the dashboard opens on: Uttar Pradesh > Varanasi > all sub-districts > Ausanpur.
const DEFAULT_STATE = 9;
const DEFAULT_DISTRICT = 187;
const DEFAULT_VILLAGE = "208818";
const STORAGE_KEY = "varanasi-dashboard-selection";

/** One village in the selected area: every census village, plus surveyed villages missing from the census list. */
export interface PlaceOption {
  village_code: string;
  village_name: string;
  population_2011: number | null;
  /** Survey data for the village, when it is on the dashboard. */
  survey?: Village;
}

interface DashboardState {
  allVillages: Village[];
  /** Surveyed villages in the selected district / sub-district. */
  filteredVillages: Village[];

  states: State[];
  districts: District[];
  subdistricts: Subdistrict[];
  /** Block / urban unit names present in the selected district (e.g. 8 CD blocks + Sadar). */
  blocks: string[];
  stateCode: number | null;
  districtCode: number | null;
  /** null = all sub-districts of the district. */
  subdistrictCode: number | null;
  /** null = all blocks / urban units of the district. */
  blockName: string | null;
  setStateCode: (code: number | null) => void;
  setDistrictCode: (code: number | null) => void;
  setSubdistrictCode: (code: number | null) => void;
  setBlockName: (name: string | null) => void;
  /** "Sadar, Varanasi" style name of the selected area. */
  areaLabel: string;

  /** Villages offered by the village dropdown (empty until a district is chosen). */
  placeOptions: PlaceOption[];
  placesLoading: boolean;
  selectedCode: string | null;
  setSelectedCode: (code: string) => void;
  /** Selects a village and moves the State / District / Sub-district dropdowns to it. */
  selectVillage: (code: string) => void;
  /** The selected village, surveyed or not. */
  selectedPlace: PlaceOption | undefined;
  /** Survey details of the selected village (undefined while loading or when it has no survey data). */
  activeVillage: VillageDetails | undefined;

  /** Surveyed / modelled inventory year (2024, 2025 complete default, 2026 projection). */
  year: number;
  setYear: (y: number) => void;
  availableYears: number[];

  /** Census codes are hidden on the dashboard until the viewer chooses to show them. */
  showCodes: boolean;
  setShowCodes: (show: boolean) => void;
  loading: boolean;
  error: Error | undefined;
}

const DashboardContext = createContext<DashboardState | null>(null);

const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

export function DashboardProvider({ children }: { children: ReactNode }) {
  const { data: apiYears } = useYears();
  const availableYears = useMemo(
    () => (apiYears && apiYears.length ? apiYears : [2024, 2025, 2026]),
    [apiYears]
  );
  const [year, setYearState] = useState<number>(DEFAULT_YEAR);
  const { data: rawVillages = [], isLoading, error } = useVillages(year);
  const allVillages = useMemo(
    () => [...rawVillages].sort((a, b) => a.village_name.localeCompare(b.village_name)),
    [rawVillages]
  );

  const [stateCode, setState] = useState<number | null>(DEFAULT_STATE);
  const [districtCode, setDistrict] = useState<number | null>(DEFAULT_DISTRICT);
  const [subdistrictCode, setSubdistrict] = useState<number | null>(null);
  const [blockName, setBlockName] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>(DEFAULT_VILLAGE);
  const [showCodes, setShowCodes] = useState(false);
  const [restored, setRestored] = useState(false);

  const setYear = useCallback((y: number) => {
    setYearState(y);
  }, []);

  // Restore the last selection and viewing preferences for this browser.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && "state" in saved) {
        setState(saved.state ?? null);
        setDistrict(saved.district ?? null);
        setSubdistrict(saved.subdistrict ?? null);
        setBlockName(typeof saved.blockName === "string" ? saved.blockName : null);
      }
      if (saved?.village) setSelectedCode(saved.village);
      if (typeof saved?.showCodes === "boolean") setShowCodes(saved.showCodes);
      if (typeof saved?.year === "number" && [2024, 2025, 2026].includes(saved.year)) setYearState(saved.year);
    } catch {}
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        state: stateCode, district: districtCode, subdistrict: subdistrictCode, blockName, village: selectedCode, showCodes, year,
      }));
    } catch {}
  }, [restored, stateCode, districtCode, subdistrictCode, blockName, selectedCode, showCodes, year]);

  const { data: states = [] } = useStates(true);
  const { data: districts = [] } = useDistricts(stateCode, true);
  const { data: subdistricts = [] } = useSubdistricts(districtCode, true);
  const subVillages = useCensusVillages(subdistrictCode, true);
  const districtVillages = useDistrictCensusVillages(subdistrictCode ? null : districtCode, true);
  const census = subdistrictCode ? subVillages : districtVillages;

  // Keep State / District / Sub-district pointed at locations that actually have data.
  useEffect(() => {
    if (states.length && (stateCode === null || !states.some((s) => s.state_code === stateCode))) {
      setState(states[0].state_code);
    }
  }, [states, stateCode]);

  useEffect(() => {
    if (districts.length && (districtCode === null || !districts.some((d) => d.district_code === districtCode))) {
      setDistrict(districts[0].district_code);
    }
  }, [districts, districtCode]);

  useEffect(() => {
    if (subdistrictCode !== null && subdistricts.length && !subdistricts.some((s) => s.subdistrict_code === subdistrictCode)) {
      setSubdistrict(null);
    }
  }, [subdistricts, subdistrictCode]);

  const districtName = districts.find((d) => d.district_code === districtCode)?.district_name;
  const subdistrictName = subdistricts.find((s) => s.subdistrict_code === subdistrictCode)?.subdistrict_name;
  const blocks = useMemo(() => {
    if (!districtCode) return [];
    const set = new Set<string>();
    for (const v of allVillages) {
      if (districtName && !same(v.district, districtName)) continue;
      if (v.block_name) set.add(v.block_name);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [allVillages, districtCode, districtName]);

  useEffect(() => {
    if (blockName !== null && blocks.length && !blocks.includes(blockName)) {
      setBlockName(null);
    }
  }, [blocks, blockName]);

  const areaLabel = blockName
    ? [blockName, districtName].filter(Boolean).join(", ")
    : subdistrictCode
      ? [subdistrictName, districtName].filter(Boolean).join(", ")
      : districtName ?? states.find((s) => s.state_code === stateCode)?.state_name ?? "";

  // Surveyed / modelled villages in the area: by census code, or by name for units outside the census village list.
  const censusCodes = useMemo(() => new Set((census.data ?? []).map((c) => c.village_code)), [census.data]);
  const filteredVillages = useMemo(() => {
    if (!districtCode) return [];
    return allVillages.filter((v) =>
      (censusCodes.has(v.village_code) || (same(v.district, districtName) && (!subdistrictCode || same(v.subdistrict, subdistrictName))))
      && (!blockName || same(v.block_name, blockName)));
  }, [allVillages, censusCodes, districtCode, districtName, subdistrictCode, subdistrictName, blockName]);

  // Only list villages that actually have data on the dashboard (including newly approved/imported villages).
  const placeOptions = useMemo<PlaceOption[]>(() => {
    if (!districtCode) return [];
    const popByCode = new Map((census.data ?? []).map((c) => [c.village_code, c.population_2011]));
    return filteredVillages
      .map((v) => ({
        village_code: v.village_code,
        village_name: v.village_name,
        population_2011: popByCode.get(v.village_code) ?? null,
        survey: v,
      }))
      .sort((a, b) => a.village_name.localeCompare(b.village_name));
  }, [census.data, districtCode, filteredVillages]);

  // Keep the selected village inside the chosen area (preferring one with survey data) once its list has loaded.
  const effectiveCode = useMemo(() => {
    if (!placeOptions.length || census.isLoading) return selectedCode;
    if (placeOptions.some((p) => p.village_code === selectedCode)) return selectedCode;
    return (placeOptions.find((p) => p.survey) ?? placeOptions[0]).village_code;
  }, [placeOptions, census.isLoading, selectedCode]);

  const selectedPlace = useMemo<PlaceOption | undefined>(() => {
    const option = placeOptions.find((p) => p.village_code === effectiveCode);
    if (option) return option;
    const v = allVillages.find((x) => x.village_code === effectiveCode);
    return v && { village_code: v.village_code, village_name: v.village_name, population_2011: null, survey: v };
  }, [placeOptions, allVillages, effectiveCode]);

  const surveyed = allVillages.some((v) => v.village_code === effectiveCode);
  const { data: activeVillage } = useVillage(surveyed ? effectiveCode : null, year);

  const setStateCode = (code: number | null) => { setState(code); setDistrict(null); setSubdistrict(null); setBlockName(null); };
  const setDistrictCode = (code: number | null) => { setDistrict(code); setSubdistrict(null); setBlockName(null); };

  const selectVillage = useCallback((code: string) => {
    setSelectedCode(code);
    setBlockName(null);
    fetchCensusVillage(code)
      .then((c) => { setState(c.state_code); setDistrict(c.district_code); setSubdistrict(c.subdistrict_code); })
      // Not in the census list (a town): show its whole district instead.
      .catch(() => setSubdistrict(null));
  }, []);

  return (
    <DashboardContext.Provider
      value={{
        allVillages,
        filteredVillages,
        states,
        districts,
        subdistricts,
        blocks,
        stateCode,
        districtCode,
        subdistrictCode,
        blockName,
        setStateCode,
        setDistrictCode,
        setSubdistrictCode: setSubdistrict,
        setBlockName,
        areaLabel,
        placeOptions,
        placesLoading: census.isLoading,
        selectedCode: effectiveCode,
        setSelectedCode,
        selectVillage,
        selectedPlace,
        activeVillage,
        year,
        setYear,
        availableYears,
        showCodes,
        setShowCodes,
        loading: !allVillages.length && isLoading,
        error,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error("useDashboard must be used inside DashboardProvider");
  return ctx;
}

/** "Name · Block", with the census code only when codes are shown. */
export const villageLabel = (v: Village, showCode = false) =>
  `${v.village_name} · ${v.block_name}${showCode ? ` · ${v.village_code}` : ""}`;
