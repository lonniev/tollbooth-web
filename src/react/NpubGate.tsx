/**
 * Sign in with an npub (a DM challenge) or an nsec (an in-browser session key).
 *
 *   begin → request_npub_proof → awaiting reply → receive_npub_proof → app
 *
 * Success is not a `verified` flag but the operator saying it now holds the
 * npub for this tab's connection (`held_by_connection`). A DM sign-in therefore
 * needs a holder connection first; a site without `operatorUrl` offers the
 * session key only.
 *
 * Around the card: the site's `welcome` (its own words about what this place
 * is for), the network's register line, and — below — `SignInSteps`, which
 * shows the sequence above with the step under way lit from this component's
 * real stage, and `SignInLinks`, the two tools a newcomer needs. Both take the
 * gate's default look here; a site restyles them through `classNames`.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { generateSecretKey, getPublicKey, nip19 } from "nostr-tools";
import { tollboothConfig } from "../config.ts";
import {
  forgetRecentLogin,
  getLastTypedNpub,
  getValidRecentLogins,
  recordRecentLogin,
  setLastTypedNpub,
  setStoredNpub,
  type RecentLogin,
} from "../identity.ts";
import { connectAsHolder, holderEnabled, isHolder } from "../holder.ts";
import { npubFromInput } from "../npubInput.ts";
import { setSessionNsec } from "../sessionNsec.ts";
import { readSignInFailure } from "../signInSituation.ts";
import { safeCourierPageUrl } from "../courier/request.ts";
import { receiveNpubProof, requestNpubProof } from "../standardTools.ts";
import { cx } from "./cx.ts";
import { NpubChip } from "./NpubField.tsx";
import SignInLinks, { type SignInLinksClassNames } from "./SignInLinks.tsx";
import SignInSteps, { type SignInStepsClassNames } from "./SignInSteps.tsx";
import { gateStage } from "./signInFlow.ts";
import Tx from "./Tx.tsx";
import { card, errBox, ghost, input, muted, primary, warnBox } from "./ui.ts";
import { useT, type Translate } from "./useT.ts";

type Stage = "begin" | "awaiting" | "checking";

export interface NpubGateClassNames {
  root?: string;
  /** Around the site's `welcome`. */
  welcome?: string;
  /** The network's register line under the heading. */
  register?: string;
  /** The "Open in browser" Courier page link, when a safe courier_url arrived. */
  courierLink?: string;
  /** The sequence strip's parts; the gate's defaults apply where unset. */
  steps?: SignInStepsClassNames;
  /** The tools list's parts; the gate's defaults apply where unset. */
  links?: SignInLinksClassNames;
  /** The line saying that signing in accepts the terms of use. */
  terms?: string;
}

export interface NpubGateProps {
  onLogin: () => void;
  /** Arrive with a key already made, for a first-timer who asked for one. */
  startFresh?: boolean;
  /** Operator fingerprint, shown so the patron can check who sent the message. */
  operatorHash?: string;
  /** A routine re-auth prompt, drawn as a calm note rather than an error. */
  notice?: string;
  /** The site's own words about what this place is for, above the card. */
  welcome?: ReactNode;
  /** The sequence strip under the card. Default true. */
  steps?: boolean;
  /** The 0xchat / Pricing Studio links under the strip. Default true. */
  links?: boolean;
  /** The trademark credit under the links. Default true; false when the page's footer carries it. */
  linksCredit?: boolean;
  /** Where the site's terms of use are. Given, the card says that signing in accepts them. */
  termsHref?: string;
  classNames?: NpubGateClassNames;
}

// Left to right, three tiles to a row, wrapping; the tile under way is the
// only one drawn in ink and accent — the rest recede.
const STEPS_LOOK: SignInStepsClassNames = {
  root: "mt-6 grid grid-cols-3 gap-y-3",
  step: "relative flex flex-col items-center px-1 text-center transition-colors",
  done: "text-[var(--tb-muted)] opacity-60",
  current: "text-[var(--tb-ink)]",
  todo: "text-[var(--tb-muted)]",
  glyph: "text-2xl leading-none",
  label: "mt-1 text-[0.6875rem] leading-tight font-medium",
  actor: "text-[0.625rem] leading-tight opacity-70",
  connector: "absolute right-[-0.35rem] top-2 text-base leading-none text-[var(--tb-muted)] opacity-50 [li:nth-child(3n)_&]:hidden",
};

const LINKS_LOOK: SignInLinksClassNames = {
  root: "mt-6 space-y-2",
  lead: `text-xs ${muted}`,
  list: "grid grid-cols-1 sm:grid-cols-2 gap-2",
  link: `${card} flex items-center gap-3 px-3 py-2.5 hover:border-[var(--tb-accent)] transition-colors`,
  logo: "h-10 w-10 shrink-0 rounded-[10px]",
  text: "min-w-0",
  name: "block text-sm font-medium",
  line: `block text-xs leading-snug ${muted}`,
  credit: `text-[0.625rem] leading-relaxed ${muted}`,
};

export default function NpubGate({
  onLogin,
  startFresh = false,
  operatorHash,
  notice,
  welcome,
  steps = true,
  links = true,
  linksCredit = true,
  termsHref,
  classNames: c = {},
}: NpubGateProps) {
  const { appName } = tollboothConfig();
  const t = useT();
  // Prefilled from what was typed last, NOT from the stored identity.
  const [value, setValue] = useState(getLastTypedNpub());
  const [stage, setStage] = useState<Stage>("begin");
  const [nonce, setNonce] = useState("");
  const [courierUrl, setCourierUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [recents, setRecents] = useState<RecentLogin[]>(() => getValidRecentLogins());
  const [generatedHint, setGeneratedHint] = useState(false);

  // Once, on arrival, and only into an empty field — a key generated over
  // something already typed would be a key that ate their nsec.
  const made = useRef(false);
  useEffect(() => {
    if (!startFresh || made.current || value.trim()) return;
    made.current = true;
    generateKey();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startFresh]);

  const trimmed = value.trim();
  const isNsec = trimmed.startsWith("nsec1") && trimmed.length > 8;
  const isNpub = trimmed.startsWith("npub1") && trimmed.length >= 60;
  // A NIP-05 address (name@domain) goes to the operator as typed; it resolves
  // the address to its key and proves that key. The browser cannot read most
  // nostr.json files itself — they send no CORS header.
  const reading = npubFromInput(trimmed);
  const isAddress = "address" in reading;
  const asksProof = isNpub || isAddress;
  const valid = isNsec || asksProof;

  function reuseRecent(entry: RecentLogin) {
    setStoredNpub(entry.npub);
    recordRecentLogin(entry.npub, Math.floor((entry.expiresAt - Date.now()) / 1000));
    onLogin();
  }

  function forget(npub: string) {
    forgetRecentLogin(npub);
    setRecents(getValidRecentLogins());
  }

  function generateKey() {
    setValue(nip19.nsecEncode(generateSecretKey()));
    setGeneratedHint(true);
    setError("");
  }

  // The session key proves the npub it derives to, so storing it at once takes
  // nothing on trust.
  function signInWithNsec() {
    setError("");
    try {
      const decoded = nip19.decode(trimmed);
      if (decoded.type !== "nsec") throw new Error("Not a bech32 nsec");
      const npub = nip19.npubEncode(getPublicKey(decoded.data as Uint8Array));
      setSessionNsec(trimmed);
      setStoredNpub(npub);
      setLastTypedNpub(npub);
      onLogin();
    } catch (e) {
      setError(t("signin.error.nsecUnreadable", { reason: (e as Error).message }));
    }
  }

  async function begin() {
    const npubToProve = trimmed;
    if (!asksProof) {
      setError(t("signin.error.invalidNpub"));
      return;
    }
    setBusy(true);
    setError("");
    setCourierUrl("");
    try {
      // The proof will stay with the operator, so this tab connects to it
      // first, by fetch, and the DM goes out.
      if (!holderEnabled()) {
        setError(t("signin.error.keyOnly"));
        return;
      }
      if (!isHolder()) await connectAsHolder();
      const r = await requestNpubProof(
        npubToProve,
        globalThis.location.origin,
        `You requested to sign in to ${appName} (${globalThis.location.host}).`,
      );
      if (r.error) return setError(r.error);
      if (!r.nonce) return setError(t("signin.error.noPhrase"));
      // Remembered for the field only. The identity is written by `finish()`,
      // once the human has answered the DM.
      setLastTypedNpub(npubToProve);
      setNonce(r.nonce);
      setCourierUrl(safeCourierPageUrl(r.courier_url) ?? "");
      setStage("awaiting");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    setError("");
    setStage("checking");
    try {
      const r = await receiveNpubProof(trimmed, nonce);
      if (r.error || !r.held_by_connection) {
        setError(r.error || t("signin.error.proofNotKept"));
        setStage("awaiting");
        return;
      }
      const npub = r.proven_npub || trimmed;
      setStoredNpub(npub);
      if (r.expires_in_seconds && r.expires_in_seconds > 0) {
        recordRecentLogin(npub, r.expires_in_seconds);
        const h = Math.floor(r.expires_in_seconds / 3600);
        setNote(
          h > 0
            ? t("signin.proofHeldHours", { hours: h })
            : t("signin.proofHeldMinutes", { minutes: Math.round(r.expires_in_seconds / 60) }),
        );
      }
      onLogin();
    } catch (e) {
      setError(t("signin.error.verificationFailed", { reason: (e as Error).message }));
      setStage("awaiting");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStage("begin");
    setNonce("");
    setCourierUrl("");
    setError("");
  }

  return (
    <div className={cx("mt-12 px-4", c.root)}>
      <h1 className="text-xl font-semibold mb-1">{t("signin.heading", { appName })}</h1>
      {welcome && <div className={cx("text-sm mb-3", c.welcome)}>{welcome}</div>}
      <p className={cx(`text-sm mb-5 ${muted}`, c.register)}>
        {t("signin.register", { appName })}
      </p>

      {notice && <div className={`mb-5 ${warnBox}`}>{notice}</div>}

      {stage === "begin" && recents.length > 0 && (
        <div className="mb-5">
          <div className={`text-xs uppercase tracking-wider mb-2 ${muted}`}>{t("signin.recent.heading")}</div>
          <div className="space-y-1.5">
            {recents.map((e) => (
              <div key={e.npub} className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => reuseRecent(e)}
                  disabled={busy}
                  title={t("signin.recent.reenter", { npub: e.npub })}
                  className={`${card} flex-1 flex items-center justify-between px-3 py-2.5 text-left hover:border-[var(--tb-accent)]`}
                >
                  <span className="font-mono text-xs truncate">{e.npub.slice(0, 12)}…{e.npub.slice(-6)}</span>
                  <span className={`text-xs shrink-0 ml-2 ${muted}`}>{ttl(e.expiresAt, t)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => forget(e.npub)}
                  disabled={busy}
                  title={t("signin.recent.forget")}
                  aria-label={t("signin.recent.forget")}
                  className={`w-9 rounded-lg border border-[var(--tb-line)] ${muted}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={`${card} p-4 space-y-3`}>
        {stage === "begin" ? (
          <>
            <label className={`block text-xs uppercase tracking-wider ${muted}`} htmlFor="tb-npub-field">
              {t("signin.field.label")}
            </label>
            <input
              id="tb-npub-field"
              data-tour="tb.gate.npub"
              type={isNsec ? "password" : "text"}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setGeneratedHint(false);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !valid || busy) return;
                if (isNsec) signInWithNsec();
                else void begin();
              }}
              placeholder={t("signin.field.placeholder")}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className={input}
            />
            {isNpub && "npub" in reading && <NpubChip npub={reading.npub} />}
            {generatedHint && (
              <div className={warnBox}>
                <Tx k="signin.generated" components={{ b: <b /> }} />
              </div>
            )}
            <button
              type="button"
              onClick={() => (isNsec ? signInWithNsec() : void begin())}
              disabled={!valid || busy}
              className={primary}
              data-tour="tb.gate.send"
            >
              {busy ? t("signin.sending") : asksProof ? t("signin.sendMessage") : t("signin.signIn")}
            </button>
            {isNsec && <p className={`text-xs ${muted}`}>{t("signin.nsecStays")}</p>}
            {asksProof && (
              <p className={`text-xs ${muted}`}>
                {t("signin.npubExplain")}
              </p>
            )}
            <p className={`text-xs pt-1 ${muted}`}>{t("signin.needIdentity")}</p>
            <button type="button" onClick={generateKey} className={ghost}>
              {t("signin.generate")}
            </button>
          </>
        ) : (
          <>
            <div className={`${warnBox} space-y-1.5`}>
              <div className="font-medium">{t("signin.sent.heading")}</div>
              <div>{t("signin.sent.reply")}</div>
              {operatorHash && (
                <div>
                  <Tx
                    k="signin.sent.fingerprint"
                    vars={{ hash: operatorHash }}
                    components={{ mono: <span className="font-mono" /> }}
                  />
                </div>
              )}
            </div>
            {nonce && (
              <div className="rounded-lg p-3 text-xs border border-[var(--tb-accent)] space-y-2">
                <div className={`uppercase tracking-wider text-[0.625rem] ${muted}`}>{t("signin.code.label")}</div>
                <div className="font-mono text-base select-all">{nonce}</div>
                {courierUrl && (
                  <div className="space-y-1">
                    <a
                      href={courierUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cx("inline-block underline", c.courierLink)}
                    >
                      {t("signin.courier.open")}
                    </a>
                    <div className={`leading-relaxed ${muted}`}>{t("signin.courier.explain")}</div>
                  </div>
                )}
                <div className={`leading-relaxed ${muted}`}>
                  <Tx k="signin.code.explain" components={{ b: <b /> }} />
                </div>
              </div>
            )}
            <button type="button" onClick={() => void finish()} disabled={busy} className={primary} data-tour="tb.gate.verify">
              {busy ? t("signin.checking") : t("signin.verify")}
            </button>
            <button type="button" onClick={() => void begin()} disabled={busy} className={ghost}>
              {t("signin.resend")}
            </button>
            <button type="button" onClick={reset} disabled={busy} className={`w-full text-xs py-1.5 ${muted}`}>
              {t("signin.differentNpub")}
            </button>
          </>
        )}

        {error && <Trouble raw={error} appName={appName} />}
        {note && <div className={`text-xs text-center italic ${muted}`}>{note}</div>}
        {termsHref && (
          <p className={c.terms ?? `text-xs text-center ${muted}`}>
            <Tx k="signin.terms" components={{ terms: <a href={termsHref} className="underline" /> }} />
          </p>
        )}
      </div>

      {steps && <SignInSteps stage={gateStage(stage, busy)} classNames={{ ...STEPS_LOOK, ...c.steps }} />}
      {links && <SignInLinks credit={linksCredit} classNames={{ ...LINKS_LOOK, ...c.links }} />}
    </div>
  );
}

/** A failure, read to the person: the lead first, the service's own words underneath. */
function Trouble({ raw, appName }: { raw: string; appName: string }) {
  const s = readSignInFailure(raw, appName);
  return (
    <div className={s.retryable ? warnBox : errBox}>
      {s.lead}
      {s.detail && <div className="mt-2 font-mono text-[0.625rem] leading-relaxed opacity-70">{s.detail}</div>}
    </div>
  );
}

function ttl(expiresAt: number, t: Translate): string {
  const min = Math.max(0, Math.floor((expiresAt - Date.now()) / 60000));
  const hr = Math.floor(min / 60);
  return hr >= 1
    ? t("signin.recent.leftHours", { hours: hr, minutes: min % 60 })
    : t("signin.recent.leftMinutes", { minutes: min });
}
