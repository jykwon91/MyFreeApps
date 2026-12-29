import { formatLoanMonth, formatMoneyCents } from "@mybookkeeper/api-client/utils/mortgageFormat";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import type { PayoffAnalysis } from "@mybookkeeper/api-client/types/mortgage/payoff-analysis";
import type { PayoffStart } from "@mybookkeeper/api-client/types/mortgage/payoff-start";
import type { PayoffStartComparison } from "@mybookkeeper/api-client/types/mortgage/payoff-start-comparison";
import type { PayoffStartRow } from "@/shared/types/mortgage/payoff-start-row";

function outcome(start: PayoffStart): string {
  if (start.interestSavedCents < 0) return `Costs ${formatMoneyCents(-start.interestSavedCents)} more`;
  return `Saves ${formatMoneyCents(start.interestSavedCents)}`;
}

/** What stops a loan being part of the comparison. */
function problem(analysis: PayoffAnalysis): string {
  switch (analysis.kind) {
    case "incomplete":
      return Object.values(analysis.problems).join(", ");
    case "payment_too_low":
      return "Payment too low";
    case "ready":
      return "";
  }
}

/** The rate the figures used: as stored, unless a different one was typed. */
function rateUsed(mortgage: Mortgage, start: PayoffStart): string {
  const stored = mortgage.interest_rate;
  return stored !== null && Number(stored) === start.ratePct ? stored : String(start.ratePct);
}

/**
 * The "Which first" rows: the computed loans in the comparison's order (best
 * first, or highest rate first with no amount), then those that can't be
 * computed, with why.
 */
export function payoffStartRows(
  loans: readonly Mortgage[],
  analyze: (mortgage: Mortgage) => PayoffAnalysis,
  comparison: PayoffStartComparison,
  hasAmount: boolean,
): PayoffStartRow[] {
  const computed = comparison.starts.flatMap((start) => {
    const mortgage = loans.find((loan) => loan.id === start.mortgageId);
    if (mortgage === undefined) return [];
    return [
      {
        mortgage,
        rate: rateUsed(mortgage, start),
        outcome: hasAmount ? outcome(start) : "Enter an amount",
        debtFree: hasAmount ? `Debt-free ${formatLoanMonth(start.debtFreeDate)}` : null,
        isBest: hasAmount && start.isBest,
      },
    ];
  });
  const listed = new Set(computed.map((row) => row.mortgage.id));
  const rest = loans
    .filter((mortgage) => !listed.has(mortgage.id))
    .map((mortgage) => ({
      mortgage,
      rate: mortgage.interest_rate,
      outcome: problem(analyze(mortgage)),
      debtFree: null,
      isBest: false,
    }));
  return [...computed, ...rest];
}
