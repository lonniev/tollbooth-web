/**
 * Display units for weather and site figures. The wire stays metric or in
 * whatever unit the peer sent; this converts at the last moment for the
 * screen. Imperial is the default when the reader's locale or clock is US.
 */

export type UnitsSystem = "imperial" | "metric";

export const UNITS_SYSTEMS: readonly UnitsSystem[] = ["imperial", "metric"];

export const HPA_PER_INHG = 33.8639;
export const MPS_PER_MPH = 0.44704;
export const METERS_PER_FOOT = 0.3048;
export const SQ_METERS_PER_ACRE = 4046.8564224;

export function isUnitsSystem(value: unknown): value is UnitsSystem {
  return value === "imperial" || value === "metric";
}

export function unitsStorageKey(prefix: string): string {
  return `${prefix}:units`;
}

/** Imperial when the browser locale is US or the clock is an America zone. */
export function defaultUnitsSystem(
  locale = typeof navigator === "undefined" ? "" : navigator.language,
  timeZone = typeof Intl === "undefined" ? "" : Intl.DateTimeFormat().resolvedOptions().timeZone,
): UnitsSystem {
  const lang = locale.toLowerCase();
  if (lang === "en-us" || lang.endsWith("-us")) return "imperial";
  if (timeZone.startsWith("America/")) return "imperial";
  return "metric";
}

export function readUnitsSystem(prefix: string): UnitsSystem {
  try {
    const raw = globalThis.localStorage?.getItem(unitsStorageKey(prefix));
    return isUnitsSystem(raw) ? raw : defaultUnitsSystem();
  } catch {
    return defaultUnitsSystem();
  }
}

export function writeUnitsSystem(prefix: string, units: UnitsSystem): void {
  try {
    globalThis.localStorage?.setItem(unitsStorageKey(prefix), units);
  } catch {
    /* the choice still applies for this page */
  }
}

function finite(value: number): boolean {
  return Number.isFinite(value);
}

function round(value: number, digits: number): string {
  return value.toFixed(digits);
}

function normUnit(unit: string | undefined): string {
  return (unit || "").trim().toLowerCase().replaceAll("°", "").replaceAll(" ", "");
}

/** Convert a temperature into the reader's scale. Unknown units pass through. */
export function convertTemperature(value: number, fromUnit: string | undefined, units: UnitsSystem): { value: number; unit: string } {
  const from = normUnit(fromUnit);
  const celsius = from === "f" || from === "fahrenheit" ? (value - 32) * (5 / 9) : value;
  if (from && from !== "c" && from !== "celsius" && from !== "f" && from !== "fahrenheit") {
    return { value, unit: fromUnit || "" };
  }
  if (units === "imperial") return { value: celsius * (9 / 5) + 32, unit: "F" };
  return { value: celsius, unit: "C" };
}

export function formatTemperature(
  value: number,
  fromUnit: string | undefined,
  units: UnitsSystem,
  digits = 0,
): string {
  if (!finite(value)) return "";
  const converted = convertTemperature(value, fromUnit, units);
  if (converted.unit === "F" || converted.unit === "C") return `${round(converted.value, digits)} °${converted.unit}`;
  return fromUnit ? `${round(value, digits)} ${fromUnit}` : round(value, digits);
}

export function formatTemperatureRange(
  min: number,
  max: number,
  fromUnit: string | undefined,
  units: UnitsSystem,
  digits = 0,
): string {
  if (!finite(min) || !finite(max)) return "";
  if (min === max) return formatTemperature(min, fromUnit, units, digits);
  const a = convertTemperature(min, fromUnit, units);
  const b = convertTemperature(max, fromUnit, units);
  if (a.unit === "F" || a.unit === "C") return `${round(a.value, digits)}–${round(b.value, digits)} °${a.unit}`;
  return `${round(min, digits)}–${round(max, digits)}${fromUnit ? ` ${fromUnit}` : ""}`;
}

function windToMps(value: number, fromUnit: string | undefined): number | null {
  const from = normUnit(fromUnit);
  if (!from || from === "m/s" || from === "ms" || from === "mps") return value;
  if (from === "mph") return value * MPS_PER_MPH;
  if (from === "km/h" || from === "kph" || from === "kmh") return value / 3.6;
  if (from === "kn" || from === "kt" || from === "knot" || from === "knots") return value * 0.514444;
  return null;
}

export function formatWind(value: number, fromUnit: string | undefined, units: UnitsSystem): string {
  if (!finite(value)) return "";
  const mps = windToMps(value, fromUnit);
  if (mps == null) return fromUnit ? `${round(value, 1)} ${fromUnit}` : round(value, 1);
  if (units === "imperial") return `${round(mps / MPS_PER_MPH, 0)} mph`;
  return `${round(mps, 1)} m/s`;
}

function pressureToHpa(value: number, fromUnit: string | undefined): number | null {
  const from = normUnit(fromUnit);
  if (!from || from === "hpa" || from === "mbar" || from === "mb") return value;
  if (from === "inhg") return value * HPA_PER_INHG;
  if (from === "pa") return value / 100;
  return null;
}

export function formatPressure(value: number, fromUnit: string | undefined, units: UnitsSystem): string {
  if (!finite(value)) return "";
  const hpa = pressureToHpa(value, fromUnit);
  if (hpa == null) return fromUnit ? `${round(value, 1)} ${fromUnit}` : round(value, 1);
  if (units === "imperial") return `${round(hpa / HPA_PER_INHG, 2)} inHg`;
  return `${round(hpa, 0)} hPa`;
}

export function formatDistance(meters: number, units: UnitsSystem): string {
  if (!finite(meters)) return "";
  if (units === "imperial") {
    const feet = meters / METERS_PER_FOOT;
    if (Math.abs(feet) >= 5280) return `${round(feet / 5280, 1)} mi`;
    return `${round(feet, 0)} ft`;
  }
  if (Math.abs(meters) >= 1000) return `${round(meters / 1000, 1)} km`;
  return `${round(meters, 0)} m`;
}

export function formatArea(acres: number, units: UnitsSystem): string {
  if (!finite(acres)) return "";
  if (units === "imperial") return `${round(acres, 1)} ac`;
  return `${round((acres * SQ_METERS_PER_ACRE) / 10_000, 1)} ha`;
}

export function formatHumidity(value: number): string {
  if (!finite(value)) return "";
  return `${round(value, 0)}%`;
}
