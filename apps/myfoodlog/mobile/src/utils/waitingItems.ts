import { DISH_OUTBOX_KIND, PHOTO_OUTBOX_KIND, PLACE_OUTBOX_KIND, VISIT_OUTBOX_KIND } from "@myfoodlog/api-client/constants/outbox";
import { dishPayloadOf, photoPayloadOf, visitPayloadOf } from "@myfoodlog/api-client/utils/visitOutbox";
import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import { OUTBOX_COPY } from "../constants/outbox";
import type { WaitingItem } from "../types/WaitingItem";

function statusOf(group: readonly OutboxRow[], sendingId: string | null): WaitingItem["status"] {
  if (group.some((row) => row.status === OUTBOX_STATUS.FAILED)) return "failed";
  return group.some((row) => row.client_id === sendingId) ? "sending" : "queued";
}

/** The visit a dish or photo row belongs to, by the visit's client_id; null for a row that isn't one or can't be read. */
function visitOf(row: OutboxRow): string | null {
  const payload = row.kind === DISH_OUTBOX_KIND ? dishPayloadOf(row) : row.kind === PHOTO_OUTBOX_KIND ? photoPayloadOf(row) : null;
  return payload === null ? null : payload.recipe.visit.client_id;
}

/**
 * What the Now tab lists from the outbox: each visit once, with its new place, its dishes and photos (Try again and Delete
 * act on all of them), and a dish or photo whose visit already reached the server on its own. The newest first.
 */
export function waitingItems(rows: readonly OutboxRow[], sendingId: string | null): WaitingItem[] {
  const visits = rows.filter((row) => row.kind === VISIT_OUTBOX_KIND);
  const visitIds = new Set(visits.map((row) => row.client_id));
  const items: WaitingItem[] = visits.map((visit) => {
    const dependents = rows.filter((row) => visitOf(row) === visit.client_id);
    const place = rows.filter((row) => row.kind === PLACE_OUTBOX_KIND && row.id === visit.depends_on);
    const group = [...place, visit, ...dependents];
    return {
      key: visit.client_id,
      clientIds: group.map((row) => row.client_id),
      place: visitPayloadOf(visit)?.place ?? null,
      title: null,
      dishes: dependents.filter((row) => row.kind === DISH_OUTBOX_KIND).length,
      photos: dependents.filter((row) => row.kind === PHOTO_OUTBOX_KIND).length,
      status: statusOf(group, sendingId),
    };
  });
  for (const row of rows) {
    const visitId = visitOf(row);
    if (visitId === null || visitIds.has(visitId)) continue;
    const dish = row.kind === DISH_OUTBOX_KIND ? dishPayloadOf(row) : null;
    items.push({ key: row.client_id, clientIds: [row.client_id], place: null, title: dish?.dish.name ?? OUTBOX_COPY.photo, dishes: 0, photos: 0, status: statusOf([row], sendingId) });
  }
  return items.reverse();
}

/** "2 visits, 1 photo": what the sync banner says is waiting. */
export function waitingSummary(rows: readonly OutboxRow[]): string {
  const counts: [string, string, string][] = [
    [VISIT_OUTBOX_KIND, "visit", "visits"],
    [DISH_OUTBOX_KIND, "dish", "dishes"],
    [PHOTO_OUTBOX_KIND, "photo", "photos"],
  ];
  return counts
    .map(([kind, one, many]) => ({ count: rows.filter((row) => row.kind === kind).length, one, many }))
    .filter(({ count }) => count > 0)
    .map(({ count, one, many }) => `${count} ${count === 1 ? one : many}`)
    .join(", ");
}
