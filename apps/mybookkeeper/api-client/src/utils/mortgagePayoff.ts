import { PAYOFF_FINAL_PAYMENT_ROLLUP_CENTS, PAYOFF_MAX_MONTHS } from "../constants/mortgagePayoff";
import type { PayoffAmounts } from "../types/mortgage/payoff-amounts";
import type { PayoffComparison } from "../types/mortgage/payoff-comparison";
import type { PayoffPlanLoan } from "../types/mortgage/payoff-plan-loan";
import type { PayoffPlanResult } from "../types/mortgage/payoff-plan-result";
import type { PayoffSchedule } from "../types/mortgage/payoff-schedule";
import type { PayoffTerms } from "../types/mortgage/payoff-terms";

/**
 * Month-by-month loan payoff, in integer cents, at one rate for the whole loan.
 */

/** One month's interest on a balance, rounded to the cent. */
export function monthlyInterestCents(balanceCents: number, ratePct: number): number {
  return Math.round((balanceCents * ratePct) / 1200);
}

/** What is still owed after a payment: nothing, once the rest is small enough to go with it. */
function balanceAfter(balanceCents: number, interestCents: number, paymentCents: number): number {
  const remaining = balanceCents + interestCents - paymentCents;
  return remaining <= PAYOFF_FINAL_PAYMENT_ROLLUP_CENTS ? 0 : remaining;
}

/** The balance after ``months`` of the required payment. */
export function balanceAfterPayments(balanceCents: number, ratePct: number, paymentCents: number, months: number): number {
  let balance = balanceCents;
  for (let month = 0; month < months && balance > 0; month += 1) {
    balance = balanceAfter(balance, monthlyInterestCents(balance, ratePct), paymentCents);
  }
  return balance;
}

/** ``null`` when the loan is not paid off within ``PAYOFF_MAX_MONTHS``. */
export function simulatePayoff(terms: PayoffTerms): PayoffSchedule | null {
  let balance = terms.balanceCents;
  let totalInterestCents = 0;
  let months = 0;
  while (balance > 0) {
    if (months === PAYOFF_MAX_MONTHS) return null;
    const interest = monthlyInterestCents(balance, terms.ratePct);
    const lump = months === 0 ? terms.lumpSumCents : 0;
    const payment = terms.monthlyPaymentCents + terms.extraMonthlyCents + lump;
    balance = balanceAfter(balance, interest, payment);
    totalInterestCents += interest;
    months += 1;
  }
  return { months, totalInterestCents };
}

/**
 * ``null`` when the required payment alone does not pay the loan off: there is
 * then no baseline to measure a saving against.
 */
export function comparePayoff(terms: PayoffTerms): PayoffComparison | null {
  const without = simulatePayoff({ ...terms, extraMonthlyCents: 0, lumpSumCents: 0 });
  if (without === null) return null;
  const withExtra = simulatePayoff(terms);
  if (withExtra === null) return null;
  return {
    without,
    with: withExtra,
    interestSavedCents: without.totalInterestCents - withExtra.totalInterestCents,
    monthsSooner: without.months - withExtra.months,
    paysOffNow: terms.lumpSumCents >= terms.balanceCents,
  };
}

/** Pays ``balances`` down in ``order`` out of ``available``; returns what's left over. */
function payInOrder(balances: number[], order: readonly number[], available: number): number {
  let left = available;
  for (const index of order) {
    const used = Math.min(left, balances[index]);
    if (used === 0) continue;
    left -= used;
    balances[index] = balanceAfter(balances[index], 0, used);
  }
  return left;
}

/**
 * Several loans paid from one budget. ``loans`` are highest rate first. The
 * extra and lump sum go to ``loans[startIndex]``; what a paid-off loan no longer
 * needs goes to the first loan still open, as do the extra and lump once the
 * starting loan is paid off. ``null`` when they aren't all paid off in time.
 */
export function simulatePayoffPlan(
  loans: readonly PayoffPlanLoan[],
  amounts: PayoffAmounts,
  startIndex: number,
): PayoffPlanResult | null {
  const balances = loans.map((loan) => loan.balanceCents);
  const months = loans.map(() => 0);
  const byRate = loans.map((_, index) => index);
  const extraOrder = [startIndex, ...byRate.filter((index) => index !== startIndex)];
  let totalInterestCents = 0;
  for (let month = 1; balances.some((balance) => balance > 0); month += 1) {
    if (month > PAYOFF_MAX_MONTHS) return null;
    const open = byRate.filter((index) => balances[index] > 0);
    let freed = 0;
    loans.forEach((loan, index) => {
      const balance = balances[index];
      if (balance === 0) {
        freed += loan.monthlyPaymentCents;
        return;
      }
      const interest = monthlyInterestCents(balance, loan.ratePct);
      totalInterestCents += interest;
      freed += Math.max(loan.monthlyPaymentCents - balance - interest, 0);
      balances[index] = balanceAfter(balance, interest, loan.monthlyPaymentCents);
    });
    payInOrder(balances, extraOrder, amounts.extraMonthlyCents + (month === 1 ? amounts.lumpSumCents : 0));
    payInOrder(balances, byRate, freed);
    for (const index of open) months[index] = month;
  }
  return { months, totalInterestCents };
}
