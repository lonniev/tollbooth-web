/**
 * Imperial / Metric as a row of chips, the current one marked. Kept under
 * `<prefix>:units`. Mechanics only: `classNames` styles it.
 */

import { useState } from "react";
import { tollboothConfig } from "../config.ts";
import type { TranslationKey } from "../i18n/index.ts";
import {
  UNITS_SYSTEMS,
  readUnitsSystem,
  writeUnitsSystem,
  type UnitsSystem,
} from "../units.ts";
import { useT } from "./useT.ts";

const NAME_KEYS: Record<UnitsSystem, TranslationKey> = {
  imperial: "units.imperial",
  metric: "units.metric",
};

export interface UnitsToggleClassNames {
  root?: string;
  chip?: string;
  active?: string;
}

export default function UnitsToggle({ classNames: c = {} }: { classNames?: UnitsToggleClassNames }) {
  const t = useT();
  const prefix = tollboothConfig().storagePrefix;
  const [units, setUnits] = useState<UnitsSystem>(() => readUnitsSystem(prefix));
  const choose = (next: UnitsSystem) => {
    writeUnitsSystem(prefix, next);
    setUnits(next);
    globalThis.dispatchEvent?.(new Event("tollbooth:units"));
  };
  return (
    <div role="radiogroup" aria-label={t("units.label")} className={c.root}>
      {UNITS_SYSTEMS.map((system) => {
        const on = system === units;
        return (
          <button
            key={system}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={t(NAME_KEYS[system])}
            className={on ? c.active ?? c.chip : c.chip}
            onClick={() => choose(system)}
          >
            {t(NAME_KEYS[system])}
          </button>
        );
      })}
    </div>
  );
}
