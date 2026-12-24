import { describe, expect, it } from "vitest";
import { isLeaseEmailRateLimited } from "../utils/isLeaseEmailRateLimited";

describe("isLeaseEmailRateLimited", () => {
  it("is the lease email allowance's 429", () => {
    expect(isLeaseEmailRateLimited({ status: 429, data: { detail: "lease_email_rate_limited" } })).toBe(true);
  });

  it.each([
    ["another 429", { status: 429, data: { detail: "Too many attempts" } }],
    ["the same detail on another status", { status: 422, data: { detail: "lease_email_rate_limited" } }],
    ["a network failure", { status: "FETCH_ERROR" }],
    ["nothing", null],
  ])("is not %s", (_label, error) => {
    expect(isLeaseEmailRateLimited(error)).toBe(false);
  });
});
