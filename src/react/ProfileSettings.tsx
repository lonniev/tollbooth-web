/**
 * Theme and text size for the Profile menu. Both controls already live in
 * this package: ThemeToggle keeps the pick and follows the system, and
 * TextSizeToggle scales the root font. This section only places them together
 * so a site can pass it to the account menu's settings slot.
 */

import TextSizeToggle, { type TextSizeToggleClassNames } from "./TextSizeToggle.tsx";
import ThemeToggle, { type ThemeToggleClassNames, type ThemeToggleProps } from "./ThemeToggle.tsx";
import { useT } from "./useT.ts";

export interface ProfileSettingsClassNames {
  root?: string;
  heading?: string;
  row?: string;
  theme?: ThemeToggleClassNames;
  textSize?: TextSizeToggleClassNames;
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
    </div>
  );
}
