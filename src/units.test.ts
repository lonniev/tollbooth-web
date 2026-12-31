import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  defaultUnitsSystem,
  formatArea,
  formatDistance,
  formatHumidity,
  formatPressure,
  formatTemperature,
  formatTemperatureRange,
  formatWind,
  readUnitsSystem,
  writeUnitsSystem,
} from "./units.ts";

describe("display units", () => {
  it("defaults to Imperial for a US locale or an America time zone", () => {
    assert.equal(defaultUnitsSystem("en-US", "UTC"), "imperial");
    assert.equal(defaultUnitsSystem("en-GB", "America/New_York"), "imperial");
    assert.equal(defaultUnitsSystem("fr-FR", "Europe/Paris"), "metric");
  });

  it("rounds weather figures and converts them for Imperial", () => {
    assert.equal(formatTemperature(-7.22, "C", "imperial"), "19 °F");
    assert.equal(formatTemperature(-7.22, "C", "metric"), "-7 °C");
    assert.equal(formatWind(0.501, "m/s", "imperial"), "1 mph");
    assert.equal(formatWind(0.501, "m/s", "metric"), "0.5 m/s");
    assert.equal(formatPressure(1025.399, "hPa", "imperial"), "30.28 inHg");
    assert.equal(formatPressure(1025.399, "hPa", "metric"), "1025 hPa");
    assert.equal(formatTemperatureRange(14.199999809265137, 21.100004196166992, "C", "imperial"), "58–70 °F");
    assert.equal(formatTemperatureRange(14.199999809265137, 21.100004196166992, "C", "metric"), "14–21 °C");
    assert.equal(formatHumidity(42.6), "43%");
  });

  it("formats distance and area in the chosen system", () => {
    assert.equal(formatDistance(100, "imperial"), "328 ft");
    assert.equal(formatDistance(100, "metric"), "100 m");
    assert.equal(formatArea(21.8, "imperial"), "21.8 ac");
    assert.equal(formatArea(21.8, "metric"), "8.8 ha");
  });

  it("keeps the pick in storage under the site prefix", () => {
    const store = new Map<string, string>();
    const previous = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    });
    try {
      writeUnitsSystem("folio", "metric");
      assert.equal(store.get("folio:units"), "metric");
      assert.equal(readUnitsSystem("folio"), "metric");
    } finally {
      Object.defineProperty(globalThis, "localStorage", { configurable: true, value: previous });
    }
  });
});
