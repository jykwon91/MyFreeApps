import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import type { Mortgage } from "../types/mortgage/mortgage";
import type { PayoffAmounts } from "../types/mortgage/payoff-amounts";
import type { PayoffLoanFields } from "../types/mortgage/payoff-loan-fields";
import type { PayoffPlanResult } from "../types/mortgage/payoff-plan-result";
import type { PayoffStartComparison } from "../types/mortgage/payoff-start-comparison";
import { simulatePayoffPlan } from "./mortgagePayoff";
import { payoffDate, payoffLoanTerms } from "./mortgagePayoffLoan";

/**
 * "Which loan first", all loans together, so every choice covers the same money
 * over the same years. Each choice sends the extra to one loan, then to the
 * highest rate still open. The baseline is the required payments alone, with a
 * paid-off loan's payment rolled on in the same way, so the saving is what the
 * extra money does and not what rolling payments does.
 */
export function comparePayoffStarts(
  mortgages: readonly Mortgage[],
  typed: Readonly<Record<string, Partial<PayoffLoanFields>>>,
  amounts: PayoffAmounts,
  decimalSeparator: DecimalSeparator,
  today: string,
): PayoffStartComparison {
  // Highest rate first, by the rate being computed with, which may be typed.
  const loans = mortgages
    .flatMap((mortgage) => {
      const terms = payoffLoanTerms(mortgage, typed[mortgage.id] ?? {}, decimalSeparator, today);
      return terms.kind === "ready" ? [{ id: mortgage.id, ...terms }] : [];
    })
    .sort((a, b) => b.ratePct - a.ratePct);
  if (loans.length === 0) return { baseline: null, starts: [] };

  const run = (startIndex: number, extra: PayoffAmounts): { result: PayoffPlanResult; debtFreeDate: string } => {
    const result = simulatePayoffPlan(loans, extra, startIndex);
    // Every loan here pays off on its required payment, so together they do.
    if (result === null) throw new Error("Loans that pay off alone did not pay off together");
    const dates = loans.map((loan, index) => payoffDate(loan.paidThrough, result.months[index]));
    return { result, debtFreeDate: dates.sort()[dates.length - 1] };
  };

  const baseline = run(0, { extraMonthlyCents: 0, lumpSumCents: 0 });
  const starts = loans
    .map((first, index) => {
      const { result, debtFreeDate } = run(index, amounts);
      return {
        mortgageId: first.id,
        ratePct: first.ratePct,
        interestSavedCents: baseline.result.totalInterestCents - result.totalInterestCents,
        debtFreeDate,
      };
    })
    // A stable sort: equal savings stay highest rate first.
    .sort((a, b) => b.interestSavedCents - a.interestSavedCents);
  // Compared in the whole dollars shown: two rows that read the same have no best.
  const dollars = (cents: number) => Math.round(cents / 100);
  const hasBest = starts.length > 1 && dollars(starts[0].interestSavedCents) > dollars(starts[1].interestSavedCents);
  return {
    baseline: { debtFreeDate: baseline.debtFreeDate },
    starts: starts.map((start, index) => ({ ...start, isBest: hasBest && index === 0 })),
  };
}
