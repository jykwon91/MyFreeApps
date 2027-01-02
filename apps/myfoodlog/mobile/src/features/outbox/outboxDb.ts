import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { openOutboxStore } from "@platform/mobile/outbox";
import { OUTBOX_DB_NAME } from "../../constants/outboxDb";

/** The visits' SQLite outbox. MyFoodLog never had an older layout, so there is nothing to migrate. */
export function openOutboxDb(): Promise<OutboxStore> {
  return openOutboxStore({ name: OUTBOX_DB_NAME });
}
