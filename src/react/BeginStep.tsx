/**
 * The gate's first step, drawn as widgets: one field (its label for a screen
 * reader; the placeholder shows what goes in it), the profile chip of a typed
 * npub, a chip naming the way in — 🔒 secure for an npub or address, ⚠️
 * convenient for an nsec — the main button, and a small "new key" control.
 *
 * Presentation only. `NpubGate` owns the value, reads it, and signs in.
 */

import { Sparkles } from "lucide-react";
import { NpubChip } from "./NpubField.tsx";
import Tx from "./Tx.tsx";
import { chip, input, primary, smallButton, warnBox } from "./ui.ts";
import { useT } from "./useT.ts";

export interface BeginStepProps {
  value: string;
  onChange: (value: string) => void;
  /** Enter in the field, or the main button. */
  onSubmit: () => void;
  onGenerate: () => void;
  isNsec: boolean;
  /** An npub or NIP-05 address: the operator will send a message to prove it. */
  asksProof: boolean;
  /** The typed npub, when it is one, for its profile chip. */
  npub?: string;
  busy: boolean;
  /** A key was just generated into the field. */
  generated: boolean;
}

export default function BeginStep({
  value,
  onChange,
  onSubmit,
  onGenerate,
  isNsec,
  asksProof,
  npub,
  busy,
  generated,
}: BeginStepProps) {
  const t = useT();
  const valid = isNsec || asksProof;
  return (
    <div className="space-y-2.5">
      <label className="sr-only" htmlFor="tb-npub-field">
        {t("signin.field.label")}
      </label>
      <input
        id="tb-npub-field"
        data-tour="tb.gate.npub"
        type={isNsec ? "password" : "text"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && valid && !busy) onSubmit();
        }}
        placeholder={t("signin.field.placeholder")}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={input}
      />
      {npub && <NpubChip npub={npub} />}
      {generated && (
        <div className={warnBox}>
          <Tx k="signin.generated" components={{ b: <b /> }} />
        </div>
      )}
      <button type="button" onClick={onSubmit} disabled={!valid || busy} className={primary} data-tour="tb.gate.send">
        {busy ? (
          t("signin.sending")
        ) : (
          <>
            <span aria-hidden>{asksProof ? "\u{1F4AC} " : "\u{1F511} "}</span>
            {asksProof ? t("signin.sendMessage") : t("signin.signIn")}
          </>
        )}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span>
          {asksProof && (
            <span className={chip}>
              <span aria-hidden>{"\u{1F512}"}</span>
              {t("signin.mode.secure")}
            </span>
          )}
          {isNsec && (
            <span className={chip}>
              <span aria-hidden>{"\u26A0\uFE0F"}</span>
              {t("signin.nsecStays")}
            </span>
          )}
        </span>
        <button type="button" onClick={onGenerate} className={smallButton}>
          <Sparkles size={12} aria-hidden />
          {t("signin.generate")}
        </button>
      </div>
    </div>
  );
}
