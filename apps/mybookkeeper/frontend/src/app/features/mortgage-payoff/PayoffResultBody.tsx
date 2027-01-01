import { AlertBox } from "@platform/ui";
import { formatMoneyCents } from "@mybookkeeper/api-client/utils/mortgageFormat";
import type { PayoffAnalysis } from "@mybookkeeper/api-client/types/mortgage/payoff-analysis";
import PayoffComparisonTable from "./PayoffComparisonTable";
import PayoffSavingsHeadline from "./PayoffSavingsHeadline";

export interface PayoffResultBodyProps {
  analysis: PayoffAnalysis;
  hasAmount: boolean;
}

export default function PayoffResultBody({ analysis, hasAmount }: PayoffResultBodyProps) {
  switch (analysis.kind) {
    case "incomplete":
      return (
        <p className="text-sm text-muted-foreground" data-testid="payoff-incomplete">
          Fill in the loan figures marked above to see the result.
        </p>
      );
    case "payment_too_low":
      return (
        <AlertBox variant="warning">
          <span data-testid="payoff-payment-too-low">
            This payment is too low to pay the loan off within 100 years: one month&apos;s interest is{" "}
            {formatMoneyCents(analysis.monthlyInterestCents)}. Check the payment and the rate.
          </span>
        </AlertBox>
      );
    case "ready":
      return (
        <>
          {hasAmount ? (
            <PayoffSavingsHeadline analysis={analysis} />
          ) : (
            <p className="text-sm text-muted-foreground" data-testid="payoff-enter-amount">
              Enter an amount to see what you&apos;d save.
            </p>
          )}
          <PayoffComparisonTable analysis={analysis} showWith={hasAmount} />
          {analysis.maturityMismatch ? (
            <AlertBox variant="warning">
              <span data-testid="payoff-maturity-warning">
                This payoff is far from the loan&apos;s maturity date. Check the balance, rate and payment.
              </span>
            </AlertBox>
          ) : null}
        </>
      );
  }
}
