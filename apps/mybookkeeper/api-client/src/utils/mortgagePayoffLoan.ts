import { addMonths, differenceInCalendarMonths, differenceInMonths, format, parseISO } from "date-fns";
import { normalizeDecimalText } from "@platform/core/utils/normalizeDecimalText";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { MORTGAGE_MAX_RATE_PCT, MORTGAGE_RATE_MAX_DECIMALS } from "../constants/mortgageFieldLimits";
import { PAYOFF_MATURITY_MISMATCH_MONTHS } from "../constants/mortgagePayoff";
import type { Mortgage } from "../types/mortgage/mortgage";
import type { PayoffAmounts } from "../types/mortgage/payoff-amounts";
import type { PayoffAnalysis } from "../types/mortgage/payoff-analysis";
import type { PayoffFieldProblems } from "../types/mortgage/payoff-field-problems";
import type { PayoffLoanFields } from "../types/mortgage/payoff-loan-fields";
import type { PayoffLoanTerms } from "../types/mortgage/payoff-loan-terms";
import { centsToMoneyText } from "./centsToMoneyText";
import { decimalTextForKeypad } from "./decimalTextForKeypad";
import { moneyTextToCents } from "./moneyTextToCents";
import { balanceAfterPayments, comparePayoff, monthlyInterestCents, simulatePayoff } from "./mortgagePayoff";

/** A stored loan and what was typed over it, turned into what the payoff calculator shows. */

/** The stored figures as field text; blank where the loan has none. */
export function payoffFieldsFromMortgage(mortgage: Mortgage, decimalSeparator: DecimalSeparator): PayoffLoanFields {
  const { monthly_principal_cents: principal, monthly_interest_cents: interest } = mortgage;
  const payment = principal === null || interest === null ? null : principal + interest;
  return {
    balance: centsToMoneyText(mortgage.current_balance_cents, decimalSeparator),
    rate: decimalTextForKeypad(mortgage.interest_rate, decimalSeparator),
    payment: centsToMoneyText(payment, decimalSeparator),
  };
}

/** A typed extra or lump sum in cents: 0 when blank, ``null`` when it can't be read. */
export function payoffAmountCents(text: string, decimalSeparator: DecimalSeparator): number | null {
  const cents = moneyTextToCents(text, decimalSeparator);
  if (cents === undefined) return null;
  return cents ?? 0;
}

function positiveCents(text: string, decimalSeparator: DecimalSeparator): number | null {
  const cents = moneyTextToCents(text, decimalSeparator);
  return cents ? cents : null;
}

function ratePct(text: string, decimalSeparator: DecimalSeparator): number | null {
  const normalized = normalizeDecimalText(text, decimalSeparator, { maxDecimals: MORTGAGE_RATE_MAX_DECIMALS });
  const rate = normalized ? Number(normalized) : 0;
  return rate > 0 && rate < MORTGAGE_MAX_RATE_PCT ? rate : null;
}

function fieldProblem(text: string, missing: string, unreadable: string): string {
  return text.trim() === "" ? missing : unreadable;
}

/**
 * ``today`` is an ISO date. Payments due since the stored balance's statement
 * date are counted as made, so extra money starts with the next one. A balance
 * typed here is taken as today's.
 */
export function payoffLoanTerms(
  mortgage: Mortgage,
  typed: Partial<PayoffLoanFields>,
  decimalSeparator: DecimalSeparator,
  today: string,
): PayoffLoanTerms {
  const fields = { ...payoffFieldsFromMortgage(mortgage, decimalSeparator), ...typed };
  const balanceCents = positiveCents(fields.balance, decimalSeparator);
  const rate = ratePct(fields.rate, decimalSeparator);
  const monthlyPaymentCents = positiveCents(fields.payment, decimalSeparator);

  if (balanceCents === null || rate === null || monthlyPaymentCents === null) {
    const problems: PayoffFieldProblems = {};
    if (balanceCents === null) {
      problems.balance = fieldProblem(fields.balance, "Needs a balance", "Enter a balance above $0");
    }
    if (rate === null) {
      problems.rate = fieldProblem(fields.rate, "Needs a rate", `Enter a rate between 0 and ${MORTGAGE_MAX_RATE_PCT}`);
    }
    if (monthlyPaymentCents === null) {
      problems.payment = fieldProblem(fields.payment, "Needs a monthly payment", "Enter a payment above $0");
    }
    return { kind: "incomplete", problems };
  }

  const asOf = parseISO(typed.balance === undefined ? (mortgage.statement_date ?? today) : today);
  const paymentsMade = Math.max(differenceInMonths(parseISO(today), asOf), 0);
  const owedCents = balanceAfterPayments(balanceCents, rate, monthlyPaymentCents, paymentsMade);
  if (owedCents === 0) {
    return { kind: "incomplete", problems: { balance: "Should be paid off by now. Enter today's balance" } };
  }
  const schedule = simulatePayoff({
    balanceCents: owedCents,
    ratePct: rate,
    monthlyPaymentCents,
    extraMonthlyCents: 0,
    lumpSumCents: 0,
  });
  if (schedule === null) {
    return { kind: "payment_too_low", monthlyInterestCents: monthlyInterestCents(owedCents, rate) };
  }
  return {
    kind: "ready",
    balanceCents: owedCents,
    ratePct: rate,
    monthlyPaymentCents,
    paidThrough: format(addMonths(asOf, paymentsMade), "yyyy-MM-dd"),
  };
}

/** The ISO date ``months`` payments after ``paidThrough``. */
export function payoffDate(paidThrough: string, months: number): string {
  return format(addMonths(parseISO(paidThrough), months), "yyyy-MM-dd");
}

export function analyzeLoanPayoff(
  mortgage: Mortgage,
  typed: Partial<PayoffLoanFields>,
  amounts: PayoffAmounts,
  decimalSeparator: DecimalSeparator,
  today: string,
): PayoffAnalysis {
  const terms = payoffLoanTerms(mortgage, typed, decimalSeparator, today);
  if (terms.kind !== "ready") return terms;
  const comparison = comparePayoff({ ...terms, ...amounts });
  // The required payment pays this loan off, so more than it does too.
  if (comparison === null) throw new Error("A loan that pays off as agreed has no comparison");

  const payoffDateWithout = payoffDate(terms.paidThrough, comparison.without.months);
  const maturity = mortgage.maturity_date === null ? null : parseISO(mortgage.maturity_date);
  return {
    kind: "ready",
    comparison,
    payoffDateWithout,
    payoffDateWith: payoffDate(terms.paidThrough, comparison.with.months),
    maturityMismatch:
      maturity !== null &&
      Math.abs(differenceInCalendarMonths(parseISO(payoffDateWithout), maturity)) > PAYOFF_MATURITY_MISMATCH_MONTHS,
  };
}

/** Highest rate first; loans with no rate last. */
export function orderByRate(mortgages: readonly Mortgage[]): Mortgage[] {
  const rank = (mortgage: Mortgage) => (mortgage.interest_rate === null ? -1 : Number(mortgage.interest_rate));
  return [...mortgages].sort((a, b) => rank(b) - rank(a));
}
