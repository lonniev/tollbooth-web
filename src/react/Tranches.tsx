/**
 * The active credit tranches in the wallet. A site may name and mark each
 * one (`decorateTranche`); with no hook the list is the same two-span line
 * it has always been.
 */

import { formatDate } from "../timezone.ts";
import { TB_TARGETS } from "../tour/tours.ts";
import { type CreditTranche } from "../standardTools.ts";
import { formatSats } from "../wallet.ts";
import { useT } from "./useT.ts";
import { useTimezone } from "./useTimezone.ts";
import type { DecorateTranche } from "./Wallet.tsx";

export default function Tranches({
  tranches,
  decorateTranche,
}: {
  tranches: CreditTranche[];
  decorateTranche?: DecorateTranche;
}) {
  const [, zone] = useTimezone();
  const t = useT();
  return (
    <section className="tb-wallet-section tb-wallet-tranches" data-tour={TB_TARGETS.walletTranches}>
      <h2 className="tb-wallet-title">{t("wallet.tranches")}</h2>
      <ul className="tb-wallet-list">
        {tranches.map((tr) => {
          const look = decorateTranche?.(tr);
          return (
            <li key={tr.id} className="tb-wallet-line">
              {look?.mark && <span className="tb-wallet-tranche-mark">{look.mark}</span>}
              <span>
                {look?.name && <span className="tb-wallet-tranche-name">{look.name}</span>}
                {t("wallet.trancheLine", { remaining: formatSats(tr.remaining_sats), amount: formatSats(tr.amount_sats) })}
              </span>
              <span>{tr.expires_at ? t("wallet.trancheExpires", { date: formatDate(tr.expires_at, zone) }) : t("wallet.trancheNoExpiry")}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
