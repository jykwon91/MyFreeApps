import { describe, expect, it } from "vitest";
import { OUTBOX_FIRST_BACKOFF_MS, OUTBOX_MAX_BACKOFF_MS, OUTBOX_MAX_WAIT_MS } from "../constants/outbox";
import { apiErrorParts } from "../utils/apiErrorParts";
import { backoffDelay } from "../utils/backoffDelay";
import { createMutex } from "../utils/createMutex";
import { failureOutcome } from "../utils/failureOutcome";
import { outboxAccountKey } from "../utils/outboxAccountKey";
import { outboxRetryAfterMs } from "../utils/outboxRetryAfterMs";
import { outboxWaitMs } from "../utils/outboxWaitMs";

describe("backoffDelay", () => {
  it("doubles from 2 s each time a send doesn't get through", () => {
    // With the jitter at its top, the wait is the whole step.
    const top = 0.9999999;
    expect(backoffDelay(1, top, null)).toBeCloseTo(2_000, 0);
    expect(backoffDelay(2, top, null)).toBeCloseTo(4_000, 0);
    expect(backoffDelay(3, top, null)).toBeCloseTo(8_000, 0);
    expect(backoffDelay(6, top, null)).toBeCloseTo(64_000, 0);
  });

  it("never waits more than 5 minutes, however many tries have failed", () => {
    expect(backoffDelay(9, 0.9999999, null)).toBeCloseTo(OUTBOX_MAX_BACKOFF_MS, 0);
    expect(backoffDelay(60, 0.9999999, null)).toBeCloseTo(OUTBOX_MAX_BACKOFF_MS, 0);
  });

  it("jitters each wait to between half and all of its step", () => {
    for (const attempts of [1, 4, 12]) {
      const step = Math.min(OUTBOX_MAX_BACKOFF_MS, OUTBOX_FIRST_BACKOFF_MS * 2 ** (attempts - 1));
      expect(backoffDelay(attempts, 0, null)).toBe(step / 2);
      expect(backoffDelay(attempts, 0.5, null)).toBe(step * 0.75);
      expect(backoffDelay(attempts, 0.9999999, null)).toBeLessThanOrEqual(step);
    }
  });

  it("waits at least as long as the server's Retry-After asks, past the 5 minute cap but never past an hour", () => {
    expect(backoffDelay(1, 0, 30_000)).toBe(30_000);
    expect(backoffDelay(1, 0, 600_000)).toBe(600_000);
    expect(backoffDelay(1, 0, 7_200_000)).toBe(3_600_000);
    // A shorter Retry-After than the backoff doesn't cut the backoff short.
    expect(backoffDelay(8, 0, 1_000)).toBe(128_000);
  });
});

describe("failureOutcome", () => {
  it("tries again on no answer, a server error, 408 and 429, keeping the server's wait", () => {
    expect(failureOutcome(undefined, null)).toEqual({ kind: "retry", retryAfterMs: null });
    expect(failureOutcome(500, null)).toEqual({ kind: "retry", retryAfterMs: null });
    expect(failureOutcome(503, 10_000)).toEqual({ kind: "retry", retryAfterMs: 10_000 });
    expect(failureOutcome(408, null)).toEqual({ kind: "retry", retryAfterMs: null });
    expect(failureOutcome(429, 30_000)).toEqual({ kind: "retry", retryAfterMs: 30_000 });
  });

  it("stops until the next sign-in on 401, and keeps the row", () => {
    expect(failureOutcome(401, null)).toEqual({ kind: "pause" });
  });

  it("gives up on any other refusal, which sending again won't change", () => {
    for (const status of [400, 403, 404, 409, 413, 422]) expect(failureOutcome(status, null)).toEqual({ kind: "poison" });
  });
});

describe("outboxWaitMs", () => {
  it("is how long is left of a wait, and 0 once it's over or for a row never made to wait", () => {
    expect(outboxWaitMs(10_500, 10_000)).toBe(500);
    expect(outboxWaitMs(10_000, 10_000)).toBe(0);
    expect(outboxWaitMs(0, 10_000)).toBe(0);
  });

  it("treats a wait longer than any the outbox sets as the clock having gone back, so the row is due", () => {
    expect(outboxWaitMs(10_000 + OUTBOX_MAX_WAIT_MS, 10_000)).toBe(OUTBOX_MAX_WAIT_MS);
    expect(outboxWaitMs(10_001 + OUTBOX_MAX_WAIT_MS, 10_000)).toBe(0);
  });
});

describe("createMutex", () => {
  it("runs work one piece at a time in the order asked, and goes on after one throws", async () => {
    const exclusive = createMutex();
    const log: string[] = [];
    let release: () => void = () => undefined;
    const first = exclusive(async () => {
      log.push("first start");
      await new Promise<void>((resolve) => (release = resolve));
      log.push("first end");
      throw new Error("boom");
    });
    const second = exclusive(async () => {
      log.push("second");
      return 2;
    });
    await Promise.resolve();
    expect(log).toEqual(["first start"]);
    release();
    await expect(first).rejects.toThrow("boom");
    await expect(second).resolves.toBe(2);
    expect(log).toEqual(["first start", "first end", "second"]);
  });
});

describe("outboxRetryAfterMs", () => {
  const NOW = Date.parse("2026-12-28T12:00:00Z");

  it("reads seconds and HTTP dates as milliseconds", () => {
    expect(outboxRetryAfterMs("30", NOW)).toBe(30_000);
    expect(outboxRetryAfterMs("Mon, 28 Dec 2026 12:01:00 GMT", NOW)).toBe(60_000);
  });

  it("never waits more than an hour, whatever the server asks", () => {
    expect(outboxRetryAfterMs("86400", NOW)).toBe(3_600_000);
    expect(outboxRetryAfterMs("Tue, 29 Dec 2026 12:00:00 GMT", NOW)).toBe(3_600_000);
  });

  it("is null without a readable header", () => {
    expect(outboxRetryAfterMs(undefined, NOW)).toBeNull();
    expect(outboxRetryAfterMs("soon", NOW)).toBeNull();
  });
});

describe("apiErrorParts", () => {
  it("reads the status and Retry-After of an RTK Query error, and nothing from anything else", () => {
    expect(apiErrorParts({ status: 429, data: {}, retryAfter: "30" })).toEqual({ status: 429, retryAfter: "30" });
    expect(apiErrorParts({ status: undefined, data: "Network Error" })).toEqual({ status: undefined, retryAfter: undefined });
    expect(apiErrorParts(new Error("boom"))).toEqual({ status: undefined, retryAfter: undefined });
    expect(apiErrorParts(null)).toEqual({ status: undefined, retryAfter: undefined });
  });
});

describe("outboxAccountKey", () => {
  it("is the sign-in email, trimmed and lowercased", () => {
    expect(outboxAccountKey("  Jason@Example.com ")).toBe("jason@example.com");
  });
});
