import type { NewOutboxRow } from "@platform/core/types/outbox/new-outbox-row";

/** A row of a visit, before the store has numbered it: `depends_on_client_id` is the row it waits for, by client_id. */
export interface PlannedOutboxRow {
  row: NewOutboxRow;
  depends_on_client_id: string | null;
}
