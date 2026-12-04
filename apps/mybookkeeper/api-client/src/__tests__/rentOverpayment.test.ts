import { describe, expect, it } from "vitest";
import type { RentPayment } from "../types/rent/rent-payment";
import { hasOverpayment, keepsAnOverpayment } from "../utils/rentOverpayment";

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
    can_keep_overpayment: false,
    ...overrides,
  };
}

describe("keepsAnOverpayment", () => {
  it("is true when the kept extra is on a charge", () => {
    expect(keepsAnOverpayment(payment({ keeps_overpayment: true, overpaid: "21.94" }))).toBe(true);
  });

  it("is false for a kept payment that no longer pays past its charge", () => {
    expect(keepsAnOverpayment(payment({ keeps_overpayment: true, overpaid: "0.00" }))).toBe(false);
  });

  it("is false when the extra was never kept", () => {
    expect(keepsAnOverpayment(payment({ keeps_overpayment: false, overpaid: "0.00" }))).toBe(false);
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
