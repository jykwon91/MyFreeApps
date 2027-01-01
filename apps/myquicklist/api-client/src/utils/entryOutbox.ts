import type { NewOutboxRow } from "@platform/core/types/outbox/new-outbox-row";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import { ENTRY_OUTBOX_KIND } from "../constants/outbox";
import type { EntryOutboxPayload } from "../types/outbox/entry-outbox-payload";

/** A note going into the outbox: queued, nothing tried yet. */
export function newEntryRow(account: string, clientId: string, text: string, capturedAt: string): NewOutboxRow<EntryOutboxPayload> {
  return {
    client_id: clientId,
    account_id: account,
    kind: ENTRY_OUTBOX_KIND,
    payload: { text },
    file_uri: null,
    depends_on: null,
    captured_at: capturedAt,
    attempts: 0,
    next_attempt_at: 0,
    status: OUTBOX_STATUS.QUEUED,
  };
}

/** What a note row holds, or null for a row that isn't one (another kind, or a payload that isn't a note's). */
export function entryPayloadOf(row: OutboxRow): EntryOutboxPayload | null {
  if (row.kind !== ENTRY_OUTBOX_KIND) return null;
  const payload = row.payload;
  if (typeof payload !== "object" || payload === null || !("text" in payload) || typeof payload.text !== "string") return null;
  return { text: payload.text };
}
