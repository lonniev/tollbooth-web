/** Class strings shared by the components, all coloured through theme.css tokens. */

export const card =
  "rounded-2xl border border-[var(--tb-line)] bg-[var(--tb-surface)] text-[var(--tb-ink)]";
export const input =
  "w-full rounded-lg px-3 py-2.5 text-sm bg-[var(--tb-surface)] text-[var(--tb-ink)] border border-[var(--tb-line)] focus:outline-none focus:border-[var(--tb-accent)] font-mono";
export const primary =
  "inline-flex w-full items-center justify-center rounded-full border border-transparent bg-[var(--tb-accent)] text-[var(--tb-on-accent)] text-sm font-medium py-2.5 no-underline whitespace-nowrap disabled:opacity-40 transition-opacity";
export const ghost =
  "w-full rounded-full text-sm py-2 border border-[var(--tb-line)] text-[var(--tb-muted)] hover:bg-[var(--tb-surface-2)] disabled:opacity-40 transition-colors";
export const iconButton =
  "inline-flex items-center justify-center rounded-full p-2 text-[var(--tb-muted)] hover:bg-[var(--tb-surface-2)] disabled:opacity-40 transition-colors";
export const muted = "text-[var(--tb-muted)]";
/** A small secondary control, for a row of them under a card's main action. */
export const smallButton = `inline-flex items-center gap-1 rounded-full px-2.5 py-1 hover:bg-[var(--tb-surface-2)] disabled:opacity-40 ${muted}`;
/** A small outlined label: a fingerprint, a mode. */
export const chip = `inline-flex items-center gap-1 rounded-full border border-[var(--tb-line)] px-2 py-0.5 text-[0.6875rem] ${muted}`;
export const errBox =
  "rounded-lg p-3 text-xs bg-[var(--tb-err-bg)] border border-[var(--tb-err-line)] text-[var(--tb-err-ink)]";
export const warnBox =
  "rounded-lg p-3 text-xs bg-[var(--tb-warn-bg)] border border-[var(--tb-warn-line)] text-[var(--tb-warn-ink)]";
