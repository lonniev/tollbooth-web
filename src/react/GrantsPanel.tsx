/**
 * Sessions and grants: the holder connections signed in as this npub, and the
 * peer grants this patron issued. Multi-select revoke, force-logout of this
 * session, and a Secure Courier step-up when a holder session asks to end
 * another session or every session.
 *
 * Laid out by `wallet.css`, like the wallet and PeersPanel. Hidden when the
 * operator does not yet list `list_active_grants`.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { shortNpub } from "../avatar.ts";
import {
  compactOrigin,
  compactUserAgent,
  listActiveGrants,
  pollHolderStepUp,
  pruneSelected,
  revokeHolderGrants,
  revokePeerGrants,
  shouldForceLogout,
  toggleSelected,
  type ActiveGrants,
  type HolderGrant,
  type HolderRevokeRequest,
  type StepUpChallenge,
} from "../grants.ts";
import { logOut } from "../identity.ts";
import { grantEndsText } from "../peers.ts";
import { formatDateTime } from "../timezone.ts";
import InfoTip from "./InfoTip.tsx";
import { NpubChip } from "./NpubField.tsx";
import RefreshButton from "./RefreshButton.tsx";
import { useT } from "./useT.ts";
import { useTimezone } from "./useTimezone.ts";

export interface GrantsPanelProps {
  /** The signed-in npub. */
  npub: string;
  /** Called after this session is revoked, so the page can show the gate. */
  onSignOut?: () => void;
}

type LoadState =
  | { kind: "checking" }
  | { kind: "hidden" }
  | { kind: "ready"; grants: ActiveGrants }
  | { kind: "failed"; message: string };

export default function GrantsPanel({ npub, onSignOut }: GrantsPanelProps) {
  const t = useT();
  const [, zone] = useTimezone();
  const [load, setLoad] = useState<LoadState>({ kind: "checking" });
  const [holders, setHolders] = useState<Set<string>>(new Set());
  const [peers, setPeers] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [stepUp, setStepUp] = useState<StepUpChallenge | null>(null);
  const pending = useRef<HolderRevokeRequest | null>(null);
  const abort = useRef<AbortController | null>(null);

  const stopPoll = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
  }, []);

  useEffect(() => () => stopPoll(), [stopPoll]);

  const refresh = useCallback(async () => {
    const got = await listActiveGrants(npub);
    if (got.kind === "unavailable") {
      setLoad({ kind: "hidden" });
      return;
    }
    if (got.kind === "failed") {
      setLoad({ kind: "failed", message: got.message });
      return;
    }
    setLoad({ kind: "ready", grants: got.grants });
    setHolders((s) => pruneSelected(s, got.grants.holder_grants.map((g) => g.holder_id)));
    setPeers((s) => pruneSelected(s, got.grants.peer_grants.map((g) => g.peer_npub)));
    setProblem("");
  }, [npub]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onChanged = () => {
      void refresh();
    };
    globalThis.addEventListener?.("tollbooth:grants-changed", onChanged);
    return () => globalThis.removeEventListener?.("tollbooth:grants-changed", onChanged);
  }, [refresh]);

  const signOutNow = useCallback(() => {
    if (onSignOut) onSignOut();
    else logOut();
  }, [onSignOut]);

  const finishHolder = useCallback(
    async (request: HolderRevokeRequest, outcome: Awaited<ReturnType<typeof revokeHolderGrants>>) => {
      if (load.kind !== "ready") return;
      if (outcome.kind === "ok") {
        setStepUp(null);
        pending.current = null;
        if (shouldForceLogout(outcome, request, load.grants.auth_mode)) {
          signOutNow();
          return;
        }
        setHolders(new Set());
        await refresh();
        return;
      }
      if (outcome.kind === "step_up") {
        pending.current = request;
        setStepUp(outcome.challenge);
        return;
      }
      setProblem(
        outcome.kind === "denied" || outcome.kind === "expired" || outcome.kind === "failed"
          ? outcome.message
          : t("grants.notRevoked"),
      );
    },
    [load, refresh, signOutNow, t],
  );

  const runHolder = useCallback(
    async (request: HolderRevokeRequest) => {
      setBusy(true);
      setProblem("");
      try {
        await finishHolder(request, await revokeHolderGrants(request, npub));
      } finally {
        setBusy(false);
      }
    },
    [finishHolder, npub],
  );

  useEffect(() => {
    if (!stepUp) return;
    const ac = new AbortController();
    abort.current = ac;
    const request = pending.current ?? {};
    void pollHolderStepUp(
      () => revokeHolderGrants({ ...request, step_up_nonce: stepUp.nonce }, npub),
      stepUp,
      { signal: ac.signal },
    ).then((outcome) => {
      if (ac.signal.aborted) return;
      void finishHolder(request, outcome);
    });
    return () => ac.abort();
  }, [stepUp, npub, finishHolder]);

  const runPeers = useCallback(
    async (peer_npubs: string[] | undefined, revoke_all: boolean) => {
      setBusy(true);
      setProblem("");
      try {
        const outcome = await revokePeerGrants(revoke_all ? { revoke_all: true } : { peer_npubs }, npub);
        if (outcome.kind === "ok") {
          setPeers(new Set());
          await refresh();
        } else setProblem(outcome.message);
      } finally {
        setBusy(false);
      }
    },
    [npub, refresh],
  );

  if (load.kind === "checking" || load.kind === "hidden") return null;
  if (load.kind === "failed") {
    return (
      <div className="tb-wallet tb-grants" data-tour="tb.account.grants">
        <section className="tb-wallet-section">
          <h2 className="tb-wallet-title">{t("grants.title")}</h2>
          <p className="tb-wallet-error">{load.message}</p>
        </section>
      </div>
    );
  }

  const { grants } = load;
  const current = grants.holder_grants.find((g) => g.is_current_holder) ?? null;
  const when = (sec: number) => (sec ? formatDateTime(new Date(sec * 1000).toISOString(), zone) : "—");

  return (
    <div className="tb-wallet tb-grants" data-tour="tb.account.grants">
      <section className="tb-wallet-section">
        <div className="tb-wallet-row tb-grants-head">
          <h2 className="tb-wallet-title">
            {t("grants.title")}
            <InfoTip text={t("grants.tip")} />
          </h2>
          <RefreshButton onRefresh={refresh} busy={busy} classNames={{ root: "tb-wallet-refresh" }} />
        </div>

        <div className="tb-peers-part">
          <h3 className="tb-wallet-subtitle">
            {t("grants.sessionsCounted", { n: grants.holder_grants.length })}
            <InfoTip text={t("grants.sessionsTip")} />
          </h3>
          {grants.holder_grants.length === 0 ? (
            <p className="tb-wallet-note">{t("grants.noSessions")}</p>
          ) : (
            <ul className="tb-wallet-list">
              {grants.holder_grants.map((g) => (
                <SessionRow
                  key={g.holder_id}
                  grant={g}
                  checked={holders.has(g.holder_id)}
                  disabled={busy || Boolean(stepUp)}
                  granted={when(g.granted_at)}
                  expires={grantEndsText(g.expires_at)}
                  onToggle={() => setHolders((s) => toggleSelected(s, g.holder_id))}
                />
              ))}
            </ul>
          )}
          <div className="tb-wallet-row">
            <button
              type="button"
              className="tb-wallet-action tb-wallet-primary"
              disabled={busy || Boolean(stepUp) || holders.size === 0}
              onClick={() => void runHolder({ holder_ids: [...holders] })}
            >
              {t("grants.revokeSelected")}
            </button>
            {current && (
              <button
                type="button"
                className="tb-wallet-action"
                disabled={busy || Boolean(stepUp)}
                onClick={() => void runHolder({ holder_ids: [current.holder_id] })}
              >
                {t("grants.signOutThis")}
              </button>
            )}
            <button
              type="button"
              className="tb-wallet-action"
              disabled={busy || Boolean(stepUp) || grants.holder_grants.length === 0}
              onClick={() => void runHolder({ revoke_all: true })}
            >
              {t("grants.revokeAllSessions")}
            </button>
          </div>
        </div>

        <div className="tb-peers-part">
          <h3 className="tb-wallet-subtitle">
            {t("grants.peersCounted", { n: grants.peer_grants.length })}
            <InfoTip text={t("grants.peersTip")} />
          </h3>
          {grants.peer_grants.length === 0 ? (
            <p className="tb-wallet-note">{t("grants.noPeers")}</p>
          ) : (
            <ul className="tb-wallet-list">
              {grants.peer_grants.map((p) => (
                <li key={p.peer_npub} className="tb-wallet-coupon tb-grants-row">
                  <label className="tb-grants-pick">
                    <input
                      type="checkbox"
                      checked={peers.has(p.peer_npub)}
                      disabled={busy}
                      onChange={() => setPeers((s) => toggleSelected(s, p.peer_npub))}
                      aria-label={t("grants.selectPeer", { npub: shortNpub(p.peer_npub) })}
                    />
                    <NpubChip npub={p.peer_npub} />
                  </label>
                  <div className="tb-wallet-note">{grantEndsText(p.expires_at)}</div>
                </li>
              ))}
            </ul>
          )}
          <div className="tb-wallet-row">
            <button
              type="button"
              className="tb-wallet-action tb-wallet-primary"
              disabled={busy || peers.size === 0}
              onClick={() => void runPeers([...peers], false)}
            >
              {t("grants.revokeSelected")}
            </button>
            <button
              type="button"
              className="tb-wallet-action"
              disabled={busy || grants.peer_grants.length === 0}
              onClick={() => void runPeers(undefined, true)}
            >
              {t("grants.revokeAllPeers")}
            </button>
          </div>
        </div>

        {stepUp && (
          <div className="tb-grants-stepup">
            <p className="tb-wallet-note">{stepUp.message || t("grants.stepUp")}</p>
            {stepUp.nonce && (
              <p className="tb-wallet-note">
                {t("grants.matchCode")} <span className="tb-peers-phrase">{stepUp.nonce}</span>
              </p>
            )}
            <div className="tb-wallet-row">
              {stepUp.courier_url && (
                <a href={stepUp.courier_url} target="_blank" rel="noopener noreferrer" className="tb-wallet-action tb-wallet-primary">
                  {t("signin.courier.open")}
                </a>
              )}
              <button
                type="button"
                className="tb-wallet-action"
                onClick={() => {
                  stopPoll();
                  setStepUp(null);
                  pending.current = null;
                }}
              >
                {t("grants.cancel")}
              </button>
            </div>
            <p className="tb-wallet-note">{t("grants.waiting")}</p>
          </div>
        )}

        {problem && <p className="tb-wallet-error">{problem}</p>}
      </section>
    </div>
  );
}

function SessionRow({
  grant,
  checked,
  disabled,
  granted,
  expires,
  onToggle,
}: {
  grant: HolderGrant;
  checked: boolean;
  disabled: boolean;
  granted: string;
  expires: string;
  onToggle: () => void;
}) {
  const t = useT();
  const origin = compactOrigin(grant.origin);
  const agent = compactUserAgent(grant.user_agent);
  return (
    <li className="tb-wallet-coupon tb-grants-row">
      <label className="tb-grants-pick">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={onToggle}
          aria-label={t("grants.selectSession", { name: grant.client_label })}
        />
        <div>
          <div className="tb-grants-name">
            <b>{grant.client_label}</b>
            {grant.is_current_holder && <span className="tb-grants-badge">{t("grants.thisSession")}</span>}
          </div>
          <div className="tb-wallet-note">
            {[origin, agent].filter(Boolean).join(" · ")}
          </div>
          <div className="tb-wallet-note">{t("grants.when", { granted, expires })}</div>
        </div>
      </label>
    </li>
  );
}
