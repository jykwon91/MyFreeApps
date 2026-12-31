import { PLACE_OUTBOX_KIND } from "@myfoodlog/api-client/constants/outbox";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";
import { isPlaceRequest } from "@myfoodlog/api-client/utils/outboxPayloadGuards";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";

/** The places still waiting on the phone to be sent (saved offline), newest first, so a second visit there reuses them. */
export function pendingPlaceRequests(rows: readonly OutboxRow[]): PlaceCreateRequest[] {
  return rows
    .filter((row) => row.kind === PLACE_OUTBOX_KIND)
    .map((row) => row.payload)
    .filter(isPlaceRequest)
    .reverse();
}
