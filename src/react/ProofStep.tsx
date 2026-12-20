/**
 * The gate's awaiting step, drawn as widgets: the code to match, the sender's
 * fingerprint, a 🔐 button to the Courier page when the operator sent a safe
 * `courier_url`, Verify, and — small, in one row — Resend and a different npub.
 *
 * Presentation only. `NpubGate` owns the stage, the request and the proof.
 */

import { RefreshCw, UserRoundPen } from "lucide-react";
import { cx } from "./cx.ts";
import { chip, muted, primary, smallButton } from "./ui.ts";
import { useT } from "./useT.ts";

export interface ProofStepProps {
  /** The confirmation code the DM carries too. */
  nonce: string;
  /** A Courier page URL already passed through `safeCourierPageUrl`; empty hides the button. */
  courierUrl: string;
  /** Operator fingerprint, so the patron can check who sent the message. */
  operatorHash?: string;
  busy: boolean;
  onVerify: () => void;
  onResend: () => void;
  onReset: () => void;
  /** Added to the 🔐 Courier button. */
  courierLinkClass?: string;
}

// Verify beside the 🔐 button: outlined, so the Courier page reads as the lead.
// Same flex centering and nowrap as `primary`, so a stretched grid cell keeps
// both labels on one line and in the middle of the pill.
const secondary =
  "inline-flex w-full items-center justify-center rounded-full text-sm font-medium py-2.5 no-underline whitespace-nowrap border border-[var(--tb-accent)] text-[var(--tb-ink)] hover:bg-[var(--tb-surface-2)] disabled:opacity-40 transition-colors";

export default function ProofStep({
  nonce,
  courierUrl,
  operatorHash,
  busy,
  onVerify,
  onResend,
  onReset,
  courierLinkClass,
}: ProofStepProps) {
  const t = useT();
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <span className="font-medium">
          <span aria-hidden>{"\u{1F4AC} "}</span>
          {t("signin.sent.heading")}
        </span>
        {operatorHash && (
          <span
            title={t("signin.sent.fingerprint")}
            className={`shrink-0 font-mono ${chip}`}
          >
            <span className="sr-only">{t("signin.sent.fingerprint")}: </span>
            <span aria-hidden>{"\u{1F512} "}</span>
            {operatorHash}
          </span>
        )}
      </div>
      {nonce && (
        <div className="rounded-xl border-2 border-[var(--tb-accent)] px-3 py-2 text-center">
          <div className={`text-[0.625rem] uppercase tracking-wider ${muted}`}>{t("signin.code.label")}</div>
          <div className="font-mono text-2xl font-semibold tracking-wide select-all">
            {nonce}
          </div>
        </div>
      )}
      {/* Two columns only once this step is wide enough; a viewport `sm:`
          breakpoint put them side by side inside a narrow card and wrapped
          the longer label. */}
      <div className="@container">
        <div className={courierUrl ? "grid items-stretch gap-2 @min-[32rem]:grid-cols-2" : undefined}>
          {courierUrl && (
            <a
              href={courierUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(primary, courierLinkClass)}
            >
              <span aria-hidden>{"\u{1F510} "}</span>
              {t("signin.courier.open")}
            </a>
          )}
          <button
            type="button"
            onClick={onVerify}
            disabled={busy}
            className={courierUrl ? secondary : primary}
            data-tour="tb.gate.verify"
          >
            {busy ? t("signin.checking") : t("signin.verify")}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1 text-xs">
        <button type="button" onClick={onResend} disabled={busy} className={smallButton}>
          <RefreshCw size={12} aria-hidden />
          {t("signin.resend")}
        </button>
        <button type="button" onClick={onReset} disabled={busy} className={smallButton}>
          <UserRoundPen size={12} aria-hidden />
          {t("signin.differentNpub")}
        </button>
      </div>
    </div>
  );
}
