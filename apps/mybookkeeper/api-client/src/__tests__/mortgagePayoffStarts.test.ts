/**
 * Which loan to start with, all loans simulated together. Reproduces the live
 * case: alone, the longer 7.125% loan "saves" far more than the shorter 8.25%
 * one, only because it has more years left.
 */
import { describe, it, expect } from "vitest";
import { comparePayoffStarts } from "../utils/mortgagePayoffStarts";
import { analyzeLoanPayoff } from "../utils/mortgagePayoffLoan";
import type { Mortgage } from "../types/mortgage/mortgage";

const BASE: Mortgage = {
  id: "base",
  user_id: "user-1",
  organization_id: "org-1",
  property_id: "property-1",
  property_name: "Peerless",
  source_document_id: null,
  lender: null,
  account_number: null,
  current_balance_cents: null,
  statement_date: "2026-12-01",
  original_principal_cents: null,
  interest_rate: null,
  rate_type: "fixed",
  fixed_until: null,
  maturity_date: null,
  term_months: null,
  monthly_principal_cents: null,
  monthly_interest_cents: 0,
  monthly_escrow_cents: null,
  notes: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

function loan(id: string, rate: string, balanceCents: number, paymentCents: number): Mortgage {
  return { ...BASE, id, interest_rate: rate, current_balance_cents: balanceCents, monthly_principal_cents: paymentCents };
}

// $180k over 15 years, $330k over 30 and $80k over 20.
const SHORT_HIGH = loan("high", "8.250", 18_000_000, 174_625);
const LONG_MIDDLE = loan("middle", "7.125", 33_000_000, 222_327);
const LOW = loan("low", "2.990", 8_000_000, 44_327);
const LOANS = [LOW, LONG_MIDDLE, SHORT_HIGH];
const EXTRA = { extraMonthlyCents: 30_000, lumpSumCents: 0 };
const NONE = { extraMonthlyCents: 0, lumpSumCents: 0 };
const TODAY = "2026-12-15";

const compare = (mortgages: Mortgage[], amounts = EXTRA) => comparePayoffStarts(mortgages, {}, amounts, ".", TODAY);
const savedBy = (mortgages: Mortgage[], amounts = EXTRA) =>
  Object.fromEntries(compare(mortgages, amounts).starts.map((start) => [start.mortgageId, start.interestSavedCents]));

describe("comparePayoffStarts", () => {
  it("ranks the shorter, higher-rate loan first even though the longer one saves more on its own", () => {
    const alone = (mortgage: Mortgage) => {
      const analysis = analyzeLoanPayoff(mortgage, {}, EXTRA, ".", TODAY);
      return analysis.kind === "ready" ? analysis.comparison.interestSavedCents : 0;
    };
    expect(alone(LONG_MIDDLE)).toBeGreaterThan(alone(SHORT_HIGH));

    const { starts } = compare(LOANS);
    expect(starts.map((start) => start.mortgageId)).toEqual(["high", "middle", "low"]);
    expect(starts[0].isBest).toBe(true);
    expect(starts.filter((start) => start.isBest)).toHaveLength(1);
    expect(starts[0].interestSavedCents).toBeGreaterThan(starts[1].interestSavedCents);
  });

  it("measures against required payments that roll over too, so no extra money saves nothing", () => {
    const { starts, baseline } = compare(LOANS, NONE);
    expect(savedBy(LOANS, NONE).high).toBe(0);
    expect(starts.every((start) => !start.isBest)).toBe(true);
    expect(baseline?.debtFreeDate).toBe(starts.find((start) => start.mortgageId === "high")?.debtFreeDate);
  });

  it("rolls a paid-off loan's payment to the next loan", () => {
    // $1,000 a month each at about 0%: alone the second takes 20 months, with the first's payment rolled on, 15.
    const first = loan("first", "0.001", 1_000_000, 100_000);
    const second = loan("second", "0.001", 2_000_000, 100_000);
    expect(compare([first, second], NONE).baseline?.debtFreeDate).toBe("2028-03-01");
  });

  it("agrees with the single-loan result when there is one loan", () => {
    const alone = analyzeLoanPayoff(SHORT_HIGH, {}, EXTRA, ".", TODAY);
    if (alone.kind !== "ready") throw new Error("expected a result");
    const [start] = compare([SHORT_HIGH]).starts;
    expect(start.interestSavedCents).toBe(alone.comparison.interestSavedCents);
    expect(start.debtFreeDate).toBe(alone.payoffDateWith);
    expect(start.isBest).toBe(false);
  });

  it("applies the lump sum to the starting loan first", () => {
    const saved = savedBy(LOANS, { extraMonthlyCents: 0, lumpSumCents: 1_000_000 });
    expect(saved.high).toBeGreaterThan(saved.low);
  });

  it("leaves out a loan it can't compute", () => {
    const unknown = { ...LONG_MIDDLE, id: "unknown", interest_rate: null };
    expect(compare([SHORT_HIGH, unknown]).starts.map((start) => start.mortgageId)).toEqual(["high"]);
  });

  it("has no baseline when no loan can be computed", () => {
    expect(compare([{ ...SHORT_HIGH, interest_rate: null }])).toEqual({ baseline: null, starts: [] });
  });

  it("sends a freed payment to the highest rate, not to the loan started with", () => {
    // B is paid off within a year. Its $500 belongs on A at 8%, whichever loan gets the extra.
    const a = loan("a", "8.000", 20_000_000, 146_753);
    const b = loan("b", "7.000", 500_000, 50_000);
    const c = loan("c", "3.000", 20_000_000, 84_321);
    expect(savedBy([a, b, c], NONE)).toEqual({ a: 0, b: 0, c: 0 });
    const saved = savedBy([a, b, c], { extraMonthlyCents: 5_000, lumpSumCents: 0 });
    expect(saved.c).toBeGreaterThan(0);
    expect(saved.a).toBeGreaterThan(saved.c);
  });

  it("orders by a typed rate, not only the stored one", () => {
    const a = loan("a", "9.000", 20_000_000, 170_000);
    const b = loan("b", "7.000", 20_000_000, 133_060);
    const c = loan("c", "5.000", 500_000, 50_000);
    const unrated = { ...a, interest_rate: null };
    const typed = comparePayoffStarts([unrated, b, c], { a: { rate: "9" } }, EXTRA, ".", TODAY);
    expect(typed).toEqual(compare([a, b, c]));
  });

  it("marks nothing best when the choices save the same", () => {
    // The lump clears both loans at once, in either order.
    const { starts } = compare([SHORT_HIGH, LONG_MIDDLE], { extraMonthlyCents: 0, lumpSumCents: 60_000_000 });
    expect(starts.map((start) => start.isBest)).toEqual([false, false]);
  });
});
