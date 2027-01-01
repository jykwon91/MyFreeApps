import { describe, expect, it } from "vitest";
import { OUTBOX_FIRST_BACKOFF_MS, OUTBOX_MAX_BACKOFF_MS } from "../constants/outbox";
import { apiErrorParts } from "../utils/apiErrorParts";
import { backoffDelay } from "../utils/backoffDelay";
import { queuedChip } from "../utils/chipLabel";
import { failureOutcome } from "../utils/failureOutcome";
import { outboxRetryAfterMs } from "../utils/outboxRetryAfterMs";
import { clientIdOfUnsaved, unsavedIdOf } from "../utils/unsavedId";
import { withOutboxRows } from "../utils/withOutboxRows";
import { entryOf } from "./fixtures/quickListFixtures";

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

describe("failureOutcome", () => {
  it("tries again on no answer, a server error, 408 and 429, keeping the server's wait", () => {
    expect(failureOutcome(undefined, null)).toEqual({ kind: "retry", retryAfterMs: null });
    expect(failureOutcome(500, null)).toEqual({ kind: "retry", retryAfterMs: null });
    expect(failureOutcome(503, 10_000)).toEqual({ kind: "retry", retryAfterMs: 10_000 });
    expect(failureOutcome(408, null)).toEqual({ kind: "retry", retryAfterMs: null });
    expect(failureOutcome(429, 30_000)).toEqual({ kind: "retry", retryAfterMs: 30_000 });
  });

  it("stops until the next sign-in on 401, and keeps the note", () => {
    expect(failureOutcome(401, null)).toEqual({ kind: "pause" });
  });

  it("gives up on any other refusal, which sending again won't change", () => {
    for (const status of [400, 403, 404, 409, 413, 422]) expect(failureOutcome(status, null)).toEqual({ kind: "poison" });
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

describe("queuedChip", () => {
  it("says the note is on the phone, in a neutral tone, offering nothing", () => {
    expect(queuedChip()).toEqual({ label: "Saved on this phone, will sync", tone: "queued", action: null });
  });
});

describe("unsaved ids", () => {
  it("go from a client_id and back, and a server id has no client_id", () => {
    expect(clientIdOfUnsaved(unsavedIdOf("c-1"))).toBe("c-1");
    expect(clientIdOfUnsaved("entry-1")).toBeNull();
  });
});

describe("withOutboxRows", () => {
  const server = entryOf({ id: "e1", client_id: "c1", captured_at: "2026-12-28T10:00:00.123456+00:00" });
  const older = entryOf({ id: unsavedIdOf("c0"), client_id: "c0", captured_at: "2026-12-28T09:00:00.000Z" });
  const newer = entryOf({ id: unsavedIdOf("c2"), client_id: "c2", captured_at: "2026-12-28T11:00:00.000Z" });

  it("puts the phone's notes among the server's by when each was jotted, newest first", () => {
    expect(withOutboxRows([server], [older, newer]).map((entry) => entry.client_id)).toEqual(["c2", "c1", "c0"]);
  });

  it("shows a note once, as the cache has it, when it is on its way or just answered", () => {
    const sending = entryOf({ id: "e2", client_id: "c2", captured_at: newer.captured_at });
    const rows = withOutboxRows([sending, server], [newer]);
    expect(rows.map((entry) => entry.id)).toEqual(["e2", "e1"]);
  });
});
