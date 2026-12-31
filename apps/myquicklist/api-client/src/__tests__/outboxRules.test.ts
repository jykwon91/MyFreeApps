import { describe, expect, it } from "vitest";
import { apiErrorParts } from "../utils/apiErrorParts";
import { queuedChip } from "../utils/chipLabel";
import { outboxRetryAfterMs } from "../utils/outboxRetryAfterMs";
import { clientIdOfUnsaved, unsavedIdOf } from "../utils/unsavedId";
import { withOutboxRows } from "../utils/withOutboxRows";
import { entryOf } from "./fixtures/quickListFixtures";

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
