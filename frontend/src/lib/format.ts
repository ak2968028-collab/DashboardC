/** Formats a number with thousands separators and fixed decimals (null -> 0 for aggregates). */
export function fmt(value: number | null | undefined, decimals = 0): string {
  return (value ?? 0).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Formats an optional village metric, preserving NULL/unmatched gaps as "No data" instead of 0. */
export function fmtOpt(value: number | null | undefined, decimals = 0, fallback = "No data"): string {
  if (value === null || value === undefined || Number.isNaN(value)) return fallback;
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const num = (value: number | null | undefined) => value ?? 0;

export const mean = (values: (number | null)[]) => {
  const valid = values.filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));
  return valid.length ? valid.reduce<number>((s, v) => s + v, 0) / valid.length : 0;
};
