/**
 * Payoff math against figures from the standard amortization formulas:
 * $100,000 at 6% over 30 years is $599.55 a month and about $115,838 of
 * interest; paying $100 more, ``-ln(1 - rB/P) / ln(1 + r)`` gives 251.5 months.
 */
import { describe, it, expect } from "vitest";
import { comparePayoff, monthlyInterestCents, simulatePayoff } from "../utils/mortgagePayoff";
import type { PayoffTerms } from "../types/mortgage/payoff-terms";

const LOAN: PayoffTerms = {
  balanceCents: 10_000_000,
  ratePct: 6,
  monthlyPaymentCents: 59_955,
  extraMonthlyCents: 0,
  lumpSumCents: 0,
};

describe("simulatePayoff", () => {
  it("amortizes a 30-year loan", () => {
    const schedule = simulatePayoff(LOAN);
    expect(schedule?.months).toBe(360);
    expect(schedule?.totalInterestCents).toBeGreaterThan(11_583_000);
    expect(schedule?.totalInterestCents).toBeLessThan(11_584_500);
  });

  it("folds a few leftover dollars into the last payment instead of adding a month", () => {
    const terms = { ...LOAN, balanceCents: 100_500, ratePct: 0, monthlyPaymentCents: 50_000 };
    expect(simulatePayoff(terms)?.months).toBe(2);
    expect(simulatePayoff({ ...terms, balanceCents: 101_001 })?.months).toBe(3);
  });

  it("rounds a month's interest to the cent", () => {
    expect(monthlyInterestCents(33_613_735, 7.125)).toBe(199_582);
  });

  it("charges one month of interest when the lump covers the balance", () => {
    expect(simulatePayoff({ ...LOAN, lumpSumCents: 10_000_000 })).toEqual({ months: 1, totalInterestCents: 50_000 });
  });

  it("applies the lump with the next payment only", () => {
    const once = simulatePayoff({ ...LOAN, balanceCents: 200_000, monthlyPaymentCents: 50_000, lumpSumCents: 100_000 });
    // 2000.00 + 10.00 - 1500.00 = 510.00; + 2.55 - 500.00 = 12.55; + 0.06 - 12.61.
    expect(once).toEqual({ months: 3, totalInterestCents: 1_261 });
  });

  it("gives up on a payment that never covers the interest", () => {
    expect(simulatePayoff({ ...LOAN, monthlyPaymentCents: 50_000 })).toBeNull();
  });

  it("pays a zero-rate loan in equal steps", () => {
    expect(simulatePayoff({ ...LOAN, ratePct: 0, monthlyPaymentCents: 100_000 })).toEqual({
      months: 100,
      totalInterestCents: 0,
    });
  });
});

describe("comparePayoff", () => {
  it("measures an extra $100 a month", () => {
    const result = comparePayoff({ ...LOAN, extraMonthlyCents: 10_000 });
    expect(result?.with.months).toBe(252);
    expect(result?.monthsSooner).toBe(108);
    expect(result?.with.totalInterestCents).toBeGreaterThan(7_590_000);
    expect(result?.with.totalInterestCents).toBeLessThan(7_600_000);
    expect(result?.interestSavedCents).toBe(
      (result?.without.totalInterestCents ?? 0) - (result?.with.totalInterestCents ?? 0),
    );
    expect(result?.paysOffNow).toBe(false);
  });

  it("saves nothing with no extra money", () => {
    expect(comparePayoff(LOAN)).toMatchObject({ interestSavedCents: 0, monthsSooner: 0 });
  });

  it("flags a lump sum at or above the balance", () => {
    expect(comparePayoff({ ...LOAN, lumpSumCents: 10_000_000 })?.paysOffNow).toBe(true);
  });

  it("has nothing to compare when the required payment is too low, even with extra", () => {
    expect(comparePayoff({ ...LOAN, monthlyPaymentCents: 50_000, extraMonthlyCents: 100_000 })).toBeNull();
  });
});
