import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import { describe, expect, it } from "vitest";
import { dishPayloadOf, photoPayloadOf, placePayloadOf, planVisitRows, recipeOf, rowsNotStored, visitClientIdOf, visitPayloadOf, withDependency } from "../utils/visitOutbox";
import { DISH, NEW_PLACE, VISIT, submission } from "./fixtures/foodLogFixtures";

function stored(planned: ReturnType<typeof planVisitRows>[number], id: number): OutboxRow {
  return { ...planned.row, id, created_at: "2026-12-30T18:05:01.000Z" };
}

describe("planVisitRows", () => {
  it("is the place, the visit, then each dish and photo, each of the kind it is", () => {
    const rows = planVisitRows(submission());
    expect(rows.map(({ row }) => [row.kind, row.client_id])).toEqual([
      ["place", "place-1"],
      ["visit", "visit-1"],
      ["dish", "dish-1"],
      ["dish", "dish-2"],
      ["photo", "photo-1"],
    ]);
  });

  it("makes the visit wait for a new place, and every dish and photo wait for the visit", () => {
    const waits = planVisitRows(submission()).map((planned) => [planned.row.client_id, planned.depends_on_client_id]);
    expect(waits).toEqual([
      ["place-1", null],
      ["visit-1", "place-1"],
      ["dish-1", "visit-1"],
      ["dish-2", "visit-1"],
      ["photo-1", "visit-1"],
    ]);
  });

  it("has no place row, and a visit that waits for nothing, when the place is already on the server", () => {
    const rows = planVisitRows(submission({ place: { kind: "server", place_id: "srv-place" }, dishes: [], photos: [] }));
    expect(rows.map((planned) => planned.row.kind)).toEqual(["visit"]);
    expect(rows[0].depends_on_client_id).toBeNull();
  });

  it("queues every row for the account, unsent, as captured when the owner saved", () => {
    for (const { row } of planVisitRows(submission())) {
      expect(row).toMatchObject({ account_id: "owner@example.com", captured_at: "2026-12-30T18:05:00.000Z", attempts: 0, next_attempt_at: 0, status: "queued" });
    }
  });

  it("keeps a photo's file on its row and no other row's", () => {
    const rows = planVisitRows(submission());
    expect(rows.map(({ row }) => row.file_uri)).toEqual([null, null, null, null, "file:///docs/photos/photo-1.jpg"]);
  });

  it("gives every dependent row the recipe to find its visit again, so it needs no other row", () => {
    const recipe = recipeOf(submission());
    expect(recipe).toEqual({ place: { kind: "queued", place: NEW_PLACE }, visit: VISIT });
    const photo = planVisitRows(submission())[4].row.payload as { recipe: unknown };
    expect(photo.recipe).toEqual(recipe);
  });
});

describe("withDependency", () => {
  it("puts the stored id of the row it waits for on the row", () => {
    const [, visit] = planVisitRows(submission());
    expect(withDependency(visit, new Map([["place-1", 7]])).depends_on).toBe(7);
  });

  it("leaves a row that waits for nothing alone", () => {
    const [place] = planVisitRows(submission());
    expect(withDependency(place, new Map()).depends_on).toBeNull();
  });

  it("refuses a row whose dependency was never stored", () => {
    const [, visit] = planVisitRows(submission());
    expect(() => withDependency(visit, new Map())).toThrow("dependency");
  });
});

describe("payload readers", () => {
  const planned = planVisitRows(submission());

  it("read each kind of row back", () => {
    expect(placePayloadOf(stored(planned[0], 1))).toEqual(NEW_PLACE);
    expect(visitPayloadOf(stored(planned[1], 2))).toEqual(recipeOf(submission()));
    expect(dishPayloadOf(stored(planned[2], 3))).toEqual({ recipe: recipeOf(submission()), dish: DISH });
    expect(photoPayloadOf(stored(planned[4], 5))).toEqual({
      recipe: recipeOf(submission()),
      taken_at: "2026-12-30T18:02:00.000Z",
      file_uri: "file:///docs/photos/photo-1.jpg",
    });
  });

  it("are null for a row of another kind", () => {
    const place = stored(planned[0], 1);
    expect(visitPayloadOf(place)).toBeNull();
    expect(dishPayloadOf(place)).toBeNull();
    expect(photoPayloadOf(place)).toBeNull();
    expect(placePayloadOf(stored(planned[1], 2))).toBeNull();
  });

  it("are null for a payload that isn't the kind's, however it came to be", () => {
    for (const payload of [null, undefined, "x", 3, {}, { ...NEW_PLACE, lat: "10" }, { ...NEW_PLACE, provider: "google" }, { ...NEW_PLACE, lat: 1, lng: null }, { ...NEW_PLACE, provider: "osm", provider_ref: "node/1", lat: null, lng: null }]) {
      expect(placePayloadOf({ ...stored(planned[0], 1), payload })).toBeNull();
    }
    // A place typed in has no position, both null.
    expect(placePayloadOf({ ...stored(planned[0], 1), payload: { ...NEW_PLACE, provider: "manual", provider_ref: null, lat: null, lng: null } })).not.toBeNull();
    expect(visitPayloadOf({ ...stored(planned[1], 2), payload: { place: { kind: "queued" }, visit: VISIT } })).toBeNull();
    expect(visitPayloadOf({ ...stored(planned[1], 2), payload: { place: { kind: "server", place_id: "p" }, visit: { ...VISIT, reaction: "great" } } })).toBeNull();
    expect(dishPayloadOf({ ...stored(planned[2], 3), payload: { recipe: recipeOf(submission()), dish: { ...DISH, name: 3 } } })).toBeNull();
  });

  it("find a photo row with no file unreadable", () => {
    expect(photoPayloadOf({ ...stored(planned[4], 5), file_uri: null })).toBeNull();
  });
});

describe("rowsNotStored", () => {
  it("leaves out a row that is already stored, such as the place of an earlier visit still waiting", () => {
    const planned = planVisitRows(submission({ photos: [] }));
    expect(rowsNotStored(planned, new Map([["place-1", 7]])).map(({ row }) => row.client_id)).toEqual(["visit-1", "dish-1", "dish-2"]);
  });

  it("keeps every row when none is stored", () => {
    const planned = planVisitRows(submission());
    expect(rowsNotStored(planned, new Map())).toEqual(planned);
  });
});

describe("visitClientIdOf", () => {
  it("is the visit a dish or photo belongs to, and null for a place or visit row", () => {
    const rows = planVisitRows(submission()).map((planned, index) => stored(planned, index + 1));
    expect(rows.map(visitClientIdOf)).toEqual([null, null, "visit-1", "visit-1", "visit-1"]);
  });
});
