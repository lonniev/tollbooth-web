/**
 * Theme, text size, and display units for the Profile menu. ThemeToggle keeps
 * the pick and follows the system, TextSizeToggle scales the root font, and
 * UnitsToggle stores Imperial or Metric. This section only places them
 * together so a site can pass it to the account menu's settings slot.
 */

import TextSizeToggle, { type TextSizeToggleClassNames } from "./TextSizeToggle.tsx";
import ThemeToggle, { type ThemeToggleClassNames, type ThemeToggleProps } from "./ThemeToggle.tsx";
import UnitsToggle, { type UnitsToggleClassNames } from "./UnitsToggle.tsx";
import { useT } from "./useT.ts";

export interface ProfileSettingsClassNames {
  root?: string;
  heading?: string;
  row?: string;
  theme?: ThemeToggleClassNames;
  textSize?: TextSizeToggleClassNames;
  units?: UnitsToggleClassNames;
}

export interface ProfileSettingsProps {
  /** The pick when nothing is stored. Default "system". */
  fallback?: ThemeToggleProps["fallback"];
  classNames?: ProfileSettingsClassNames;
}

export default function ProfileSettings({ fallback = "system", classNames: c = {} }: ProfileSettingsProps) {
  const t = useT();
  return (
    <div className={c.root}>
      <div className={c.heading}>{t("account.appearanceHeading")}</div>
      <div className={c.row}>
        <ThemeToggle
          themes={["light", "dark"]}
          fallback={fallback}
          classNames={c.theme}
        />
      </div>
      <div className={c.row}>
        <TextSizeToggle classNames={c.textSize} />
      </div>
      <div className={c.row}>
        <UnitsToggle classNames={c.units} />
      </div>
    </div>
  );
}
