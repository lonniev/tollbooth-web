/**
 * A decorative accounting-kind mark. Hidden from assistive tech so the
 * existing labels stay the accessible name.
 */

import { ACCOUNTING_KIND, type AccountingKind } from "./accountingKind.ts";

export default function AccountingMark({ kind }: { kind: AccountingKind }) {
  return (
    <span className="tb-wallet-kind" data-kind={kind} aria-hidden="true">
      {ACCOUNTING_KIND[kind]}
    </span>
  );
}
