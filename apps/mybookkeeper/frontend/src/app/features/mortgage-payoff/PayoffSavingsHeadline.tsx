import { formatLoanMonth, formatMoneyCents, formatMonths } from "@mybookkeeper/api-client/utils/mortgageFormat";
import type { PayoffAnalysis } from "@mybookkeeper/api-client/types/mortgage/payoff-analysis";

export interface PayoffSavingsHeadlineProps {
  analysis: Extract<PayoffAnalysis, { kind: "ready" }>;
}

export default function PayoffSavingsHeadline({ analysis }: PayoffSavingsHeadlineProps) {
  const { comparison, payoffDateWith } = analysis;
  return (
    <div className="space-y-1" data-testid="payoff-headline">
      {comparison.paysOffNow ? <p className="text-sm font-semibold">Pays off the loan now</p> : null}
      <p className="text-sm text-muted-foreground">Interest saved</p>
      <p className="text-3xl font-semibold" data-testid="payoff-interest-saved">
        {formatMoneyCents(comparison.interestSavedCents)}
      </p>
      <p className="text-sm">
        {comparison.monthsSooner > 0 ? `Paid off ${formatMonths(comparison.monthsSooner)} sooner` : "Paid off no sooner"}
        {`. New payoff date: ${formatLoanMonth(payoffDateWith)}.`}
      </p>
    </div>
  );
}
