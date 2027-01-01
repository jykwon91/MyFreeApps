import { formatLoanMonth, formatMoneyCents } from "@mybookkeeper/api-client/utils/mortgageFormat";
import type { PayoffAnalysis } from "@mybookkeeper/api-client/types/mortgage/payoff-analysis";

export interface PayoffComparisonTableProps {
  analysis: Extract<PayoffAnalysis, { kind: "ready" }>;
  /** Without an extra amount there is only the loan as it stands. */
  showWith: boolean;
}

export default function PayoffComparisonTable({ analysis, showWith }: PayoffComparisonTableProps) {
  const { comparison, payoffDateWith, payoffDateWithout } = analysis;
  return (
    <table className="w-full text-sm" data-testid="payoff-comparison">
      <thead>
        <tr className="text-xs text-muted-foreground">
          <td />
          {showWith ? <th scope="col" className="text-right font-medium py-1">With extra</th> : null}
          <th scope="col" className="text-right font-medium py-1">Without</th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-t">
          <th scope="row" className="text-left font-normal py-2">Payoff date</th>
          {showWith ? <td className="text-right font-medium">{formatLoanMonth(payoffDateWith)}</td> : null}
          <td className="text-right">{formatLoanMonth(payoffDateWithout)}</td>
        </tr>
        <tr className="border-t">
          <th scope="row" className="text-left font-normal py-2">Interest left to pay</th>
          {showWith ? (
            <td className="text-right font-medium">{formatMoneyCents(comparison.with.totalInterestCents)}</td>
          ) : null}
          <td className="text-right">{formatMoneyCents(comparison.without.totalInterestCents)}</td>
        </tr>
      </tbody>
    </table>
  );
}
