import { PAYOFF_FINAL_PAYMENT_ROLLUP_CENTS, PAYOFF_MAX_MONTHS } from "../constants/mortgagePayoff";
import type { PayoffComparison } from "../types/mortgage/payoff-comparison";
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
