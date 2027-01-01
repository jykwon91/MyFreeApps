import { describe, expect, it } from "vitest";
import { PLAID_INVESTMENTS_UNAVAILABLE_DETAIL } from "../constants/plaidNotConfigured";
import { isPlaidInvestmentsUnavailable } from "../utils/isPlaidInvestmentsUnavailable";

describe("isPlaidInvestmentsUnavailable", () => {
  it("is the investments 503 only, not a setup 503 or another status with the same words", () => {
    expect(isPlaidInvestmentsUnavailable({ status: 503, data: { detail: PLAID_INVESTMENTS_UNAVAILABLE_DETAIL } })).toBe(true);
    expect(isPlaidInvestmentsUnavailable({ status: 503, data: { detail: "Bank sync isn't set up on this server" } })).toBe(false);
    expect(isPlaidInvestmentsUnavailable({ status: 503, data: {} })).toBe(false);
    expect(isPlaidInvestmentsUnavailable({ status: 502, data: { detail: PLAID_INVESTMENTS_UNAVAILABLE_DETAIL } })).toBe(false);
  });
});
