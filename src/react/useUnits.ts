import { useEffect, useState } from "react";
import { tollboothConfig } from "../config.ts";
import { readUnitsSystem, type UnitsSystem } from "../units.ts";

/** The stored Imperial / Metric pick, updated when Profile settings change it. */
export function useUnits(): UnitsSystem {
  const prefix = tollboothConfig().storagePrefix;
  const [units, setUnits] = useState<UnitsSystem>(() => readUnitsSystem(prefix));
  useEffect(() => {
    const sync = () => setUnits(readUnitsSystem(prefix));
    globalThis.addEventListener?.("tollbooth:units", sync);
    globalThis.addEventListener?.("storage", sync);
    return () => {
      globalThis.removeEventListener?.("tollbooth:units", sync);
      globalThis.removeEventListener?.("storage", sync);
    };
  }, [prefix]);
  return units;
}
