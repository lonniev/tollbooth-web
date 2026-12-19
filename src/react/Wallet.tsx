/**
 * The patron's wallet at this operator: one layout, one scope and one behavior on
 * every Tollbooth DPYC™ site. It is the brand, so it has no layout props. A site
 * says where it goes, restyles it through the variables in `wallet.css`, and may
 * name and mark the amount tiles (`decorateTile`) and the credit tranches
 * (`decorateTranche`).
 *
 * A balance nobody has read is a dash, never 0: showing 0 to someone with funds
 * sends them to buy credits they already own.
 */

import { useId, useState, type ReactNode } from "react";
import { formatDate, formatDateTime } from "../timezone.ts";
import {
  getAccountStatement,
  type AccountStatementResult,
  type CheckBalanceResult,
  type CreditTranche,
} from "../standardTools.ts";
import { TB_TARGETS } from "../tour/tours.ts";
import { formatSats } from "../wallet.ts";
import AccountingMark from "./AccountingMark.tsx";
import { statementPurchaseKind } from "./accountingKind.ts";
import CouponsPanel from "./CouponsPanel.tsx";
import Tranches from "./Tranches.tsx";
import { useBalance } from "./useBalance.ts";
import { useT } from "./useT.ts";
import { useTimezone } from "./useTimezone.ts";
import TopUp from "./TopUp.tsx";

export interface TileDecoration {
  /** A name above the amount, e.g. "Seed Packet". */
  name?: string;
  /** A small glyph on the tile. */
  mark?: ReactNode;
}

export type DecorateTile = (sats: number) => TileDecoration | undefined;

/** A name and mark for one active credit tranche, e.g. "French roast" and 🔥. */
export type DecorateTranche = (tr: CreditTranche) => TileDecoration | undefined;

/** On the card: a date and a clock, no seconds. The title keeps the seconds. */
const EXPIRY_SHOWN: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };
const EXPIRY_EXACT: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "medium" };

function BalanceStat({ kind, label, value }: { kind: "deposited" | "consumed" | "expired" | "tranches"; label: string; value: string }) {
  return (
    <div className="tb-wallet-stat">
      <dd className="tb-wallet-stat-value">{value}</dd>
      <dt className="tb-wallet-stat-label">
        <AccountingMark kind={kind} />
        {label}
      </dt>
    </div>
  );
}

/**
 * The balance, the same card on every site. The amount leads. Refresh sits
 * with the title, so it is not left alone under an empty stretch of card.
 * Deposited, consumed, expired and the active tranches are a grid that wraps
 * when the card is narrow — a phone, or the top-up modal. Next expiry is a
 * date and a clock; the seconds are on the time, for a hover.
 */
function Balance({ bal, error, refresh }: { bal: CheckBalanceResult | null; error: string | null; refresh: () => Promise<void> }) {
  const [, zone] = useTimezone();
  const t = useT();
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const pending = bal?.pending_invoices ?? 0;
  const expiring = bal?.expiring_within_24h_sats ?? 0;
  const expiry = bal?.next_expiration_iso;
  const notes = Boolean(error || bal?.vault_unavailable || pending > 0 || expiring > 0);

  async function onRefresh() {
    if (busy) return;
    setBusy(true);
    try {
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tb-wallet-section tb-wallet-balance" aria-labelledby={titleId}>
      <div className="tb-wallet-balance-head">
        <h2 id={titleId} className="tb-wallet-title">{t("wallet.balance")}</h2>
        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={busy}
          aria-busy={busy}
          className="tb-wallet-action tb-wallet-refresh"
        >
          {t("wallet.refresh")}
        </button>
      </div>
      <p className="tb-wallet-hero">
        <AccountingMark kind="balance" />
        <span className="tb-wallet-figure">{formatSats(error ? null : bal?.balance_api_sats)}</span>
        <span className="tb-wallet-unit">sats</span>
      </p>
      {bal && !error && (
        <dl className="tb-wallet-stats">
          <BalanceStat kind="deposited" label={t("wallet.deposited")} value={formatSats(bal.total_deposited_api_sats)} />
          <BalanceStat kind="consumed" label={t("wallet.consumed")} value={formatSats(bal.total_consumed_api_sats)} />
          {!!bal.total_expired_api_sats && (
            <BalanceStat kind="expired" label={t("wallet.expired")} value={formatSats(bal.total_expired_api_sats)} />
          )}
          <BalanceStat
            kind="tranches"
            label={t("wallet.activeTranches", { count: bal.active_tranches ?? 0 })}
            value={formatSats(bal.active_tranches ?? 0)}
          />
        </dl>
      )}
      {notes && (
        <div className="tb-wallet-notes">
          {error && <p className="tb-wallet-error">{t("wallet.balanceError", { error })}</p>}
          {bal?.vault_unavailable && (
            <p className="tb-wallet-note">{bal.warning ?? t("wallet.ledgerStale")}</p>
          )}
          {pending > 0 && (
            <p className="tb-wallet-note">
              <AccountingMark kind="invoice" />
              {t("wallet.pendingInvoices", { count: pending })}
            </p>
          )}
          {expiring > 0 && (
            <p className="tb-wallet-note">
              <AccountingMark kind="nextExpiry" />
              {t("wallet.expiringSoon", { n: formatSats(expiring) })}
            </p>
          )}
        </div>
      )}
      {expiry && (
        <p className="tb-wallet-expiry">
          <span className="tb-wallet-expiry-label">
            <AccountingMark kind="nextExpiry" />
            {t("wallet.nextExpiry")}
          </span>
          <time dateTime={expiry} title={formatDateTime(expiry, zone, EXPIRY_EXACT)}>
            {formatDateTime(expiry, zone, EXPIRY_SHOWN)}
          </time>
        </p>
      )}
    </section>
  );
}



function Statement() {
  const [, zone] = useTimezone();
  const t = useT();
  const [stmt, setStmt] = useState<AccountStatementResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const r = await getAccountStatement(30);
      if (r.error) setError(r.error);
      else setStmt(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const purchases = stmt?.purchase_history ?? [];
  const usage = stmt?.tool_usage_all_time ?? [];

  return (
    <section className="tb-wallet-section tb-wallet-statement" data-tour={TB_TARGETS.walletStatement}>
      <h2 className="tb-wallet-title">{t("wallet.statement")}</h2>
      <div className="tb-wallet-row">
        <button type="button" disabled={loading} onClick={() => void load()} className="tb-wallet-action">
          {loading ? t("wallet.loading") : stmt ? t("wallet.refreshStatement") : t("wallet.loadStatement")}
        </button>
      </div>
      {error && <p className="tb-wallet-error">{error}</p>}
      {stmt && (
        <>
          <h3 className="tb-wallet-subtitle">
            <AccountingMark kind="deposited" />
            {t("wallet.purchases")}
          </h3>
          {purchases.length === 0 ? (
            <p className="tb-wallet-note">{t("wallet.noPurchases")}</p>
          ) : (
            <ul className="tb-wallet-list">
              {purchases.map((p) => (
                <li key={p.invoice_id} className="tb-wallet-line">
                  <span>{p.created_at ? formatDate(p.created_at, zone) : "—"}</span>
                  <span className="tb-wallet-amount">
                    <AccountingMark kind={statementPurchaseKind(p.status, p.api_sats_credited)} />
                    {t("wallet.sats", { n: formatSats(p.amount_sats) })}
                  </span>
                  <span>
                    {p.api_sats_credited
                      ? t("wallet.purchaseCredited", { status: p.status, n: formatSats(p.api_sats_credited) })
                      : p.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="tb-wallet-subtitle">
            <AccountingMark kind="consumed" />
            {t("wallet.usage")}
          </h3>
          {usage.length === 0 ? (
            <p className="tb-wallet-note">{t("wallet.noPaidCalls")}</p>
          ) : (
            <ul className="tb-wallet-list">
              {usage.map((u) => (
                <li key={u.tool} className="tb-wallet-line">
                  <span>{u.tool}</span>
                  <span className="tb-wallet-amount">
                    <AccountingMark kind="consumed" />
                    {t("wallet.usageLine", { count: u.calls, n: formatSats(u.calls), sats: formatSats(u.api_sats) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** Balance and top-up: the one short form, for a Profile or a modal. */
export function BalanceAndTopUp({ decorateTile }: { decorateTile?: DecorateTile }) {
  const { bal, error, refresh } = useBalance({ fresh: true });
  return (
    <div className="tb-wallet">
      <Balance bal={bal} error={error} refresh={refresh} />
      <TopUp onSettled={refresh} decorateTile={decorateTile} />
    </div>
  );
}

function Funds({ decorateTile, decorateTranche }: { decorateTile?: DecorateTile; decorateTranche?: DecorateTranche }) {
  const { bal, error, refresh } = useBalance({ fresh: true });
  const t = useT();
  return (
    <>
      <h1 className="tb-wallet-heading">{t("wallet.heading")}</h1>
      <Balance bal={bal} error={error} refresh={refresh} />
      <TopUp onSettled={refresh} decorateTile={decorateTile} />
      {bal?.tranches && bal.tranches.length > 0 && <Tranches tranches={bal.tranches} decorateTranche={decorateTranche} />}
      <CouponsPanel />
    </>
  );
}

/** The wallet above its statement, for a page that puts the statement lower down. */
export function WalletFunds({ decorateTile, decorateTranche }: { decorateTile?: DecorateTile; decorateTranche?: DecorateTranche }) {
  return <div className="tb-wallet"><Funds decorateTile={decorateTile} decorateTranche={decorateTranche} /></div>;
}

/** The statement, for a page showing `WalletFunds`. */
export function WalletStatement() {
  return <div className="tb-wallet"><Statement /></div>;
}

/** The whole wallet, always in this order. */
export default function Wallet({ decorateTile, decorateTranche }: { decorateTile?: DecorateTile; decorateTranche?: DecorateTranche }) {
  return (
    <div className="tb-wallet">
      <Funds decorateTile={decorateTile} decorateTranche={decorateTranche} />
      <Statement />
    </div>
  );
}
