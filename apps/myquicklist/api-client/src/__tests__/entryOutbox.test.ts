import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import { describe, expect, it } from "vitest";
import { entryPayloadOf, newEntryRow } from "../utils/entryOutbox";

function stored(overrides: Partial<OutboxRow> = {}): OutboxRow {
  return { ...newEntryRow("a@example.com", "c1", "oat milk", "2026-12-28T11:00:00.000Z"), id: 1, created_at: "2026-12-28T11:00:01.000Z", ...overrides };
}

describe("newEntryRow", () => {
  it("is a queued row of the note kind holding the words, with nothing tried and no file or dependency", () => {
    expect(newEntryRow("a@example.com", "c1", "oat milk", "2026-12-28T11:00:00.000Z")).toEqual({
      client_id: "c1",
      account_id: "a@example.com",
      kind: "entry",
      payload: { text: "oat milk" },
      file_uri: null,
      depends_on: null,
      captured_at: "2026-12-28T11:00:00.000Z",
      attempts: 0,
      next_attempt_at: 0,
      status: "queued",
    });
  });
});

describe("entryPayloadOf", () => {
  it("is the words of a note row", () => {
    expect(entryPayloadOf(stored())).toEqual({ text: "oat milk" });
  });

  it("is null for a row of another kind, or whose payload isn't a note's", () => {
    expect(entryPayloadOf(stored({ kind: "photo" }))).toBeNull();
    for (const payload of [null, undefined, "oat milk", 3, {}, { text: 3 }]) expect(entryPayloadOf(stored({ payload }))).toBeNull();
  });
});
