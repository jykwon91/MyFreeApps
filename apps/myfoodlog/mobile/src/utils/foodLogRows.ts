import { DISH_OUTBOX_KIND, PHOTO_OUTBOX_KIND, PLACE_OUTBOX_KIND, VISIT_OUTBOX_KIND } from "@myfoodlog/api-client/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";

const FOOD_LOG_KINDS: ReadonlySet<string> = new Set([PLACE_OUTBOX_KIND, VISIT_OUTBOX_KIND, DISH_OUTBOX_KIND, PHOTO_OUTBOX_KIND]);

/** A row of a kind this build sends: one of a kind it doesn't know (from a newer build) is neither shown nor counted. */
export function isFoodLogRow(row: OutboxRow): boolean {
  return FOOD_LOG_KINDS.has(row.kind);
}
