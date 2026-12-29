import { formatMoneyCents } from "@mybookkeeper/api-client/utils/mortgageFormat";
import type { PayoffAnalysis } from "@mybookkeeper/api-client/types/mortgage/payoff-analysis";

/** What one "Which first" row says on its right: the saving, or what stops there being one. */
export function payoffRowOutcome(analysis: PayoffAnalysis, hasAmount: boolean): string {
  switch (analysis.kind) {
    case "incomplete":
      return Object.values(analysis.problems).join(", ");
    case "payment_too_low":
      return "Payment too low";
    case "ready":
      return hasAmount ? `Saves ${formatMoneyCents(analysis.comparison.interestSavedCents)}` : "Enter an amount";
  }
}
