import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import { pendingPlaceRequests } from "../src/utils/pendingPlaceRequests";

function placeRow(id: number, name: string, status: OutboxRow["status"]): OutboxRow {
  const payload = { client_id: `c${id}`, provider: "manual", provider_ref: null, name, address: null, cuisine: null, lat: null, lng: null };
  return { id, client_id: `c${id}`, account_id: "a", kind: "place", payload, file_uri: null, depends_on: null, attempts: 0, next_attempt_at: 0, status, captured_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z" };
}

describe("pendingPlaceRequests", () => {
  it("offers places still going, newest first, and not a refused one or another kind of row", () => {
    const visit = { ...placeRow(4, "Not a place", OUTBOX_STATUS.QUEUED), kind: "visit" };
    const rows = [placeRow(1, "Older Cafe", OUTBOX_STATUS.QUEUED), placeRow(2, "Refused Cafe", OUTBOX_STATUS.FAILED), placeRow(3, "Newer Cafe", OUTBOX_STATUS.QUEUED), visit];
    expect(pendingPlaceRequests(rows).map((request) => request.name)).toEqual(["Newer Cafe", "Older Cafe"]);
  });
});
