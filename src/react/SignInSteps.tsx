/**
 * The sequence under the sign-in card: what happens, who does it, and which
 * step is under way now — read from the gate's real stage, never guessed.
 *
 * Mechanics only. It renders an ordered list — meant to run left to right and
 * wrap — with `data-state` on each step (`done` / `current` / `todo`),
 * `aria-current="step"` on the ones under way, a glyph, the label, the actor
 * as a caption, and a `connector` between tiles; every class is the site's
 * through `classNames`. Without them the markup is plain and inherits from
 * the page.
 */

import { cx } from "./cx.ts";
import {
  SIGN_IN_ACTOR_KEYS,
  SIGN_IN_STEPS,
  stepState,
  type SignInActor,
  type SignInStage,
  type SignInStep,
} from "./signInFlow.ts";
import { useT } from "./useT.ts";

export interface SignInStepsClassNames {
  root?: string;
  step?: string;
  /** Added to a step by its state. */
  done?: string;
  current?: string;
  todo?: string;
  /** The emoji. */
  glyph?: string;
  label?: string;
  /** Who acts, as a caption. */
  actor?: string;
  /** The mark between tiles (not after the last). */
  connector?: string;
}

export interface SignInStepsProps {
  stage: SignInStage;
  /** Default: the package's nine. */
  steps?: readonly SignInStep[];
  /** Names for the actors. Default: You / This page / The operator / Your Nostr client. */
  actors?: Readonly<Record<SignInActor, string>>;
  /** Accessible name of the list. Default "How signing in works". */
  label?: string;
  classNames?: SignInStepsClassNames;
}

export default function SignInSteps({
  stage,
  steps = SIGN_IN_STEPS,
  actors,
  label,
  classNames: c = {},
}: SignInStepsProps) {
  const t = useT();
  return (
    <ol aria-label={label === undefined ? t("signin.steps.label") : label} className={cx("m-0 list-none p-0", c.root)} data-tour="tb.gate.steps">
      {steps.map((s, i) => {
        const state = stepState(s, stage);
        return (
          <li
            key={s.id}
            data-state={state}
            aria-current={state === "current" ? "step" : undefined}
            className={cx(c.step, c[state])}
          >
            <span aria-hidden className={c.glyph}>
              {s.glyph}
            </span>
            <span className={c.label}>{s.labelKey ? t(s.labelKey) : s.label}</span>
            <span className={c.actor}>{actors ? actors[s.actor] : t(SIGN_IN_ACTOR_KEYS[s.actor])}</span>
            {i < steps.length - 1 && (
              <span aria-hidden className={c.connector}>
                {"\u203A"}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
