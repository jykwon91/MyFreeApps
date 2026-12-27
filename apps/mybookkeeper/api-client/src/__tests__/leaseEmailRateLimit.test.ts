import { describe, expect, it } from "vitest";
import { leaseEmailTooMany, leaseExtendEmailTooMany, leaseMadeText } from "../constants/leaseEmailLimits";
import { leaseEmailRateLimit } from "../utils/leaseEmailRateLimit";
import { tryAgainIn } from "../utils/tryAgainIn";

const limited = (retry_after_seconds: unknown) => ({
  status: 429,
  data: { detail: { code: "lease_email_rate_limited", retry_after_seconds } },
});

describe("leaseEmailRateLimit", () => {
  it("reads the wait from the body", () => {
    expect(leaseEmailRateLimit(limited(1830))).toEqual({ retryAfterSeconds: 1830 });
  });

  it.each([["missing", undefined], ["not a number", "soon"], ["zero", 0]])("has no wait when it is %s", (_label, value) => {
    expect(leaseEmailRateLimit(limited(value))).toEqual({ retryAfterSeconds: null });
  });

  it.each([
    ["another 429", { status: 429, data: { detail: "Too many attempts" } }],
    ["the same code on another status", { status: 422, data: { detail: { code: "lease_email_rate_limited" } } }],
    ["a network failure", { status: "FETCH_ERROR" }],
    ["nothing", null],
  ])("is null for %s", (_label, error) => {
    expect(leaseEmailRateLimit(error)).toBeNull();
  });
});

describe("tryAgainIn", () => {
  it.each([
    [1, "Try again in a minute."],
    [60, "Try again in a minute."],
    [61, "Try again in about 2 minutes."],
    [1830, "Try again in about 31 minutes."],
    [3600, "Try again in about 60 minutes."],
    [null, "Try again later."],
  ])("says %s seconds as %j", (seconds, copy) => {
    expect(tryAgainIn(seconds)).toBe(copy);
  });
});

describe("the limit messages", () => {
  it("name the wait", () => {
    expect(leaseEmailTooMany(1830)).toBe("That's a lot of lease emails in the last hour. Try again in about 31 minutes.");
    expect(leaseExtendEmailTooMany(45)).toBe(
      "That's a lot of lease emails in the last hour, so nothing was changed. Try again in a minute. " +
        "Or extend without emailing and send the addendum to the tenant yourself.",
    );
  });
});

describe("leaseMadeText", () => {
  it("adds that the email was not sent, with the wait", () => {
    expect(leaseMadeText("Lease generated.", 1830)).toBe(
      "Lease generated. The email was not sent: limit reached. Try again in about 31 minutes.",
    );
  });

  it.each([[null], [undefined]])("is the made text alone when the email was not skipped (%s)", (skipped) => {
    expect(leaseMadeText("Lease generated.", skipped)).toBe("Lease generated.");
  });
});
