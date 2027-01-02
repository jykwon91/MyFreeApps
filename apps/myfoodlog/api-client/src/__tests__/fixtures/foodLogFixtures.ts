import type { DishFields } from "../../types/dish/dish-fields";
import type { PlaceCreateRequest } from "../../types/place/place-create-request";
import type { VisitSubmission } from "../../types/outbox/visit-submission";
import type { VisitFields } from "../../types/visit/visit-fields";

export const ACCOUNT = "owner@example.com";

export const NEW_PLACE: PlaceCreateRequest = {
  client_id: "place-1",
  provider: "osm",
  provider_ref: "node/1",
  name: "Sample Noodle House",
  address: "1 Example Street",
  cuisine: "noodle",
  lat: 10.123,
  lng: 20.456,
};

export const VISIT: VisitFields = {
  client_id: "visit-1",
  visited_at: "2026-12-30T18:00:00.000Z",
  local_tz: "America/Chicago",
  left_at: null,
  reaction: "loved",
  would_return: true,
  notes: "Sample notes",
};

export const DISH: DishFields = { client_id: "dish-1", name: "Sample noodles", reaction: "loved", order_again: null };

export function submission(overrides: Partial<VisitSubmission> = {}): VisitSubmission {
  return {
    account: ACCOUNT,
    captured_at: "2026-12-30T18:05:00.000Z",
    place: { kind: "new", request: NEW_PLACE },
    visit: VISIT,
    dishes: [DISH, { ...DISH, client_id: "dish-2", name: "Sample soup" }],
    photos: [{ client_id: "photo-1", file_uri: "file:///docs/photos/photo-1.jpg", taken_at: "2026-12-30T18:02:00.000Z" }],
    ...overrides,
  };
}
