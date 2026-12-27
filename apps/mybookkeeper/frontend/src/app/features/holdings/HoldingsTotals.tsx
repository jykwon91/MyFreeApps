import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import type { HoldingTotals } from "@mybookkeeper/api-client/types/investments/holding-totals";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { formatGainLossPercent } from "@mybookkeeper/api-client/utils/holdingFormat";
import { countHoldingsWithoutValue, hasNoKnownValue } from "@mybookkeeper/api-client/utils/holdingValueCoverage";
import FinancialAccountTotalTile from "@/app/features/financial-accounts/FinancialAccountTotalTile";
import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";

export interface HoldingsTotalsProps {
  totals: HoldingTotals;
  /** The holdings the totals add up, to say when some have no value. */
  holdings: readonly Holding[];
  currency: string;
}

function gainLossText(totals: HoldingTotals, currency: string): string {
  if (totals.gain_loss_cents === null) return "—";
  const sign = totals.gain_loss_cents > 0 ? "+" : "";
  return `${sign}${formatAccountBalance(totals.gain_loss_cents, currency)} (${formatGainLossPercent(totals.gain_loss_percent)})`;
}

/** Value, cost basis and gain / loss of the holdings shown. A value the server couldn't work out is said so, never shown as $0.00. */
export default function HoldingsTotals({ totals, holdings, currency }: HoldingsTotalsProps) {
  const money = (cents: number | null) => (cents === null ? "—" : formatAccountBalance(cents, currency));
  const withoutValue = countHoldingsWithoutValue(holdings);
  const valueText = hasNoKnownValue(holdings) ? MSG.totalValueNotAvailable : money(totals.value_cents);
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="holdings-totals">
        <FinancialAccountTotalTile label={MSG.totalValue} value={valueText} testId="holdings-total-value" emphasis />
        <FinancialAccountTotalTile label={MSG.totalCostBasis} value={money(totals.cost_basis_cents)} testId="holdings-total-cost-basis" />
        <FinancialAccountTotalTile label={MSG.totalGainLoss} value={gainLossText(totals, currency)} testId="holdings-total-gain-loss" />
      </div>
      {withoutValue > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="holdings-value-coverage">{MSG.valueMissingCoverage(withoutValue)}</p>
      ) : null}
      <p className="text-xs text-muted-foreground">{MSG.gainLossCoverage}</p>
    </div>
  );
}
