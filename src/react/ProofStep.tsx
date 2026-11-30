/**
 * The gate's awaiting step, drawn as widgets: the code to match, the sender's
 * fingerprint, a 🔐 button to the Courier page when the operator sent a safe
 * `courier_url`, Verify, and — small, in one row — Resend and a different npub.
 *
 * Presentation only. `NpubGate` owns the stage, the request and the proof.
 */

import { RefreshCw, UserRoundPen } from "lucide-react";
import { cx } from "./cx.ts";
import { muted, primary } from "./ui.ts";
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
const secondary =
  "w-full rounded-full text-sm font-medium py-2.5 border border-[var(--tb-accent)] text-[var(--tb-ink)] hover:bg-[var(--tb-surface-2)] disabled:opacity-40 transition-colors";
const small = `inline-flex items-center gap-1 rounded-full px-2.5 py-1 hover:bg-[var(--tb-surface-2)] disabled:opacity-40 ${muted}`;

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
            className={`shrink-0 rounded-full border border-[var(--tb-line)] px-2 py-0.5 font-mono text-[0.6875rem] ${muted}`}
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
      <div className={courierUrl ? "grid gap-2 sm:grid-cols-2" : undefined}>
        {courierUrl && (
          <a
            href={courierUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cx(`block text-center ${primary}`, courierLinkClass)}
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
      <div className="flex flex-wrap items-center justify-center gap-1 text-xs">
        <button type="button" onClick={onResend} disabled={busy} className={small}>
          <RefreshCw size={12} aria-hidden />
          {t("signin.resend")}
        </button>
        <button type="button" onClick={onReset} disabled={busy} className={small}>
          <UserRoundPen size={12} aria-hidden />
          {t("signin.differentNpub")}
        </button>
      </div>
    </div>
  );
}
