import { describe, expect, it } from "vitest";
import type { RentPayment } from "../types/rent/rent-payment";
import {
  canKeepOverpayment,
  hasOverpayment,
  keptOverpaymentState,
  overpaymentFailureMessage,
} from "../utils/rentOverpayment";

function payment(overrides: Partial<RentPayment>): RentPayment {
  return {
    transaction_id: "t1",
    paid_on: "2026-10-15",
    amount: "680.00",
    payer_name: null,
    payment_method: null,
    unapplied: "0.00",
    applied_to: ["Oct 15 – Oct 31, 2026"],
    keeps_overpayment: false,
    overpaid: "0.00",
    keep_choice_outdated: false,
    keepable_overpayment: "0.00",
    ...overrides,
  };
}

describe("keptOverpaymentState", () => {
  it("is none when no choice is stored", () => {
    expect(keptOverpaymentState(payment({}))).toBe("none");
  });

  it("is applied when the kept amount is set aside", () => {
    expect(keptOverpaymentState(payment({ keeps_overpayment: true, overpaid: "21.94" }))).toBe("applied");
  });

  it("is outdated, not hidden, when the payment's amount changed since the choice", () => {
    expect(
      keptOverpaymentState(payment({ keeps_overpayment: true, keep_choice_outdated: true })),
    ).toBe("outdated");
  });
});

describe("canKeepOverpayment", () => {
  it("is true when the ledger offers an amount", () => {
    expect(canKeepOverpayment(payment({ keepable_overpayment: "21.94" }))).toBe(true);
  });

  it("is false when nothing is offered", () => {
    expect(canKeepOverpayment(payment({}))).toBe(false);
  });
});

describe("hasOverpayment", () => {
  it.each([
    ["21.94", true],
    ["0.01", true],
    ["0.00", false],
  ])("%s -> %s", (amount, expected) => {
    expect(hasOverpayment(amount)).toBe(expected);
  });
});

describe("overpaymentFailureMessage", () => {
  it("passes on the server's reason for a conflict", () => {
    const error = { status: 409, data: { detail: "This payment has no extra to keep." } };
    expect(overpaymentFailureMessage(error)).toBe("This payment has no extra to keep.");
  });

  it.each([
    [{ status: 500, data: { detail: "Internal Server Error" } }],
    [{ status: "FETCH_ERROR" }],
    [undefined],
  ])("falls back to a retry message for %j", (error) => {
    expect(overpaymentFailureMessage(error)).toBe("Couldn't change that payment. Please try again.");
  });
});
