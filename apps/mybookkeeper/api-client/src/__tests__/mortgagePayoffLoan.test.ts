import { describe, it, expect } from "vitest";
import { analyzeLoanPayoff, orderByRate, payoffAmountCents, payoffFieldsFromMortgage } from "../utils/mortgagePayoffLoan";
import type { Mortgage } from "../types/mortgage/mortgage";

const MORTGAGE: Mortgage = {
  id: "mtg-a",
  user_id: "user-1",
  organization_id: "org-1",
  property_id: "property-1",
  property_name: "6734 Peerless",
  source_document_id: null,
  lender: "TDECU",
  account_number: null,
  current_balance_cents: 10_000_000,
  statement_date: "2026-08-01",
  original_principal_cents: null,
  interest_rate: "6.000",
  rate_type: "fixed",
  fixed_until: null,
  maturity_date: null,
  term_months: null,
  monthly_principal_cents: 9_955,
  monthly_interest_cents: 50_000,
  monthly_escrow_cents: 87_081,
  notes: null,
  created_at: "2026-08-01T00:00:00Z",
  updated_at: "2026-08-01T00:00:00Z",
};
const NONE = { extraMonthlyCents: 0, lumpSumCents: 0 };
const TODAY = "2026-12-15";

describe("payoffFieldsFromMortgage", () => {
  it("sums principal and interest and leaves escrow out", () => {
    expect(payoffFieldsFromMortgage(MORTGAGE, ".")).toEqual({ balance: "100000", rate: "6.000", payment: "599.55" });
  });

  it("leaves the payment blank when either half is missing", () => {
    expect(payoffFieldsFromMortgage({ ...MORTGAGE, monthly_interest_cents: null }, ".").payment).toBe("");
  });
});

describe("payoffAmountCents", () => {
  it("reads blank as zero and refuses text and negatives", () => {
    expect(payoffAmountCents("", ".")).toBe(0);
    expect(payoffAmountCents("1,250.50", ".")).toBe(125_050);
    expect(payoffAmountCents("abc", ".")).toBeNull();
    expect(payoffAmountCents("-5", ".")).toBeNull();
  });
});

describe("analyzeLoanPayoff", () => {
  it("counts the payoff month from the statement date", () => {
    expect(analyzeLoanPayoff(MORTGAGE, {}, NONE, ".", TODAY)).toMatchObject({
      kind: "ready",
      payoffDateWithout: "2056-08-01",
    });
  });

  it("puts the lump and extra after the payments made since an old statement", () => {
    const amounts = { extraMonthlyCents: 0, lumpSumCents: 5_000_000 };
    const old = analyzeLoanPayoff({ ...MORTGAGE, statement_date: "2025-12-01" }, {}, amounts, ".", TODAY);
    // Twelve payments on, $98,772 is owed; counted from the statement the saving would include a year already gone.
    const current = analyzeLoanPayoff(MORTGAGE, { balance: "98772" }, amounts, ".", "2026-12-01");
    if (old.kind !== "ready" || current.kind !== "ready") throw new Error("expected both to be ready");
    expect(old.comparison).toEqual(current.comparison);
    expect(old.payoffDateWithout).toBe(current.payoffDateWithout);
  });

  it("asks for today's balance when the statement is so old the loan should be paid off", () => {
    const done = { ...MORTGAGE, current_balance_cents: 100_000, statement_date: "2025-01-01" };
    expect(analyzeLoanPayoff(done, {}, NONE, ".", TODAY)).toEqual({
      kind: "incomplete",
      problems: { balance: "Should be paid off by now. Enter today's balance" },
    });
  });

  it("counts from today once the balance is typed over", () => {
    expect(analyzeLoanPayoff(MORTGAGE, { balance: "100000" }, NONE, ".", TODAY)).toMatchObject({
      payoffDateWithout: "2056-12-15",
    });
  });

  it("names every missing figure", () => {
    const bare = { ...MORTGAGE, current_balance_cents: null, interest_rate: null, monthly_principal_cents: null };
    expect(analyzeLoanPayoff(bare, {}, NONE, ".", TODAY)).toEqual({
      kind: "incomplete",
      problems: { balance: "Needs a balance", rate: "Needs a rate", payment: "Needs a monthly payment" },
    });
  });

  it("completes a loan from what is typed", () => {
    const bare = { ...MORTGAGE, interest_rate: null };
    expect(analyzeLoanPayoff(bare, { rate: "6" }, NONE, ".", TODAY).kind).toBe("ready");
  });

  it("refuses figures that can't be used", () => {
    expect(analyzeLoanPayoff(MORTGAGE, { balance: "0", rate: "40", payment: "abc" }, NONE, ".", TODAY)).toEqual({
      kind: "incomplete",
      problems: {
        balance: "Enter a balance above $0",
        rate: "Enter a rate between 0 and 25",
        payment: "Enter a payment above $0",
      },
    });
  });

  it("says when the payment doesn't cover the interest", () => {
    expect(analyzeLoanPayoff(MORTGAGE, { payment: "500" }, NONE, ".", TODAY)).toEqual({
      kind: "payment_too_low",
      monthlyInterestCents: 50_000,
    });
  });

  it("flags a payoff far from the recorded maturity date", () => {
    const near = analyzeLoanPayoff({ ...MORTGAGE, maturity_date: "2056-08-01" }, {}, NONE, ".", TODAY);
    const far = analyzeLoanPayoff({ ...MORTGAGE, maturity_date: "2040-01-01" }, {}, NONE, ".", TODAY);
    expect(near).toMatchObject({ maturityMismatch: false });
    expect(far).toMatchObject({ maturityMismatch: true });
  });
});

describe("orderByRate", () => {
  it("puts the highest rate first and a loan with no rate last", () => {
    const loans = [
      { ...MORTGAGE, id: "low", interest_rate: "2.990" },
      { ...MORTGAGE, id: "none", interest_rate: null },
      { ...MORTGAGE, id: "high", interest_rate: "8.250" },
    ];
    expect(orderByRate(loans).map((loan) => loan.id)).toEqual(["high", "low", "none"]);
  });
});
