import { ENTRY_OUTBOX_KIND } from "@myquicklist/api-client/constants/outbox";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { openOutboxStore } from "@platform/mobile/outbox";
import { OUTBOX_DB_NAME } from "../../constants/outboxDb";

/** The notes' SQLite outbox. A 1.0 database (rows of words) is migrated to the shared layout, each row a note. */
export function openOutboxDb(): Promise<OutboxStore> {
  return openOutboxStore({ name: OUTBOX_DB_NAME, legacyTextKind: ENTRY_OUTBOX_KIND });
}
