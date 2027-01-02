import { MAX_DISHES_PER_VISIT, MAX_PHOTOS_PER_VISIT } from "@myfoodlog/api-client/constants/limits";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { PlaceCandidate } from "@myfoodlog/api-client/types/place/place-candidate";
import type { VisitDraft } from "../src/types/VisitDraft";
import { noteText, singleLine } from "../src/utils/controlCharacters";
import { draftToSubmission } from "../src/utils/draftToSubmission";
import { OWN_PLACES_SHOWN } from "../src/constants/logVisit";
import { matchingPlaces } from "../src/utils/matchingPlaces";
import { candidateRequest, manualRequest } from "../src/utils/placeCandidateRequest";
import { EMPTY_VISIT_DRAFT, isDraftStarted, visitDraftReducer } from "../src/utils/visitDraftReducer";

const CONTEXT = { account: "owner@example.com", savedAt: "2026-12-30T18:05:00.000Z", visitedAt: "2026-12-30T18:00:00.000Z", timeZone: "America/Chicago", visitClientId: "visit-1" };
const CANDIDATE: PlaceCandidate = { provider_ref: "node/1", name: "Sample Noodle House", address: "1 Example Street", cuisine: "noodle", lat: 10.123, lng: 20.456 } as PlaceCandidate;
const NEW_PLACE = { kind: "new", request: candidateRequest(CANDIDATE, "place-1") } as const;
const dish = (n: number) => ({ client_id: `dish-${n}`, name: `Dish ${n}`, reaction: null, order_again: null });
const photo = (n: number) => ({ client_id: `photo-${n}`, file_uri: `file:///docs/food-log-photos/photo-${n}.jpg`, taken_at: null });

describe("the visit draft", () => {
  it("is not started until something is entered, and a note of spaces is nothing", () => {
    expect(isDraftStarted(EMPTY_VISIT_DRAFT)).toBe(false);
    expect(isDraftStarted(visitDraftReducer(EMPTY_VISIT_DRAFT, { type: "notes-set", notes: "   " }))).toBe(false);
    expect(isDraftStarted(visitDraftReducer(EMPTY_VISIT_DRAFT, { type: "reaction-set", reaction: "loved" }))).toBe(true);
  });

  it("holds no more dishes or photos than a visit can take", () => {
    let draft: VisitDraft = EMPTY_VISIT_DRAFT;
    for (let n = 0; n <= MAX_DISHES_PER_VISIT; n += 1) draft = visitDraftReducer(draft, { type: "dish-added", dish: dish(n) });
    for (let n = 0; n <= MAX_PHOTOS_PER_VISIT; n += 1) draft = visitDraftReducer(draft, { type: "photo-added", photo: photo(n) });
    expect(draft.dishes).toHaveLength(MAX_DISHES_PER_VISIT);
    expect(draft.photos).toHaveLength(MAX_PHOTOS_PER_VISIT);
  });

  it("removes one dish or photo by its id", () => {
    let draft = visitDraftReducer(EMPTY_VISIT_DRAFT, { type: "dish-added", dish: dish(1) });
    draft = visitDraftReducer(draft, { type: "dish-added", dish: dish(2) });
    draft = visitDraftReducer(draft, { type: "dish-removed", clientId: "dish-1" });
    expect(draft.dishes.map((d) => d.client_id)).toEqual(["dish-2"]);
  });
});

describe("saving the draft", () => {
  it("makes the submission the outbox plans rows from", () => {
    let draft = visitDraftReducer(EMPTY_VISIT_DRAFT, { type: "place-chosen", place: NEW_PLACE });
    draft = visitDraftReducer(draft, { type: "reaction-set", reaction: "loved" });
    draft = visitDraftReducer(draft, { type: "would-return-set", wouldReturn: true });
    draft = visitDraftReducer(draft, { type: "notes-set", notes: "  Great broth\n\nBusy  " });
    draft = visitDraftReducer(draft, { type: "dish-added", dish: dish(1) });
    draft = visitDraftReducer(draft, { type: "photo-added", photo: photo(1) });
    const submission = draftToSubmission(draft, CONTEXT);
    expect(submission.place).toEqual({ kind: "new", request: NEW_PLACE.request });
    expect(submission.visit).toMatchObject({ client_id: "visit-1", visited_at: CONTEXT.visitedAt, local_tz: "America/Chicago", reaction: "loved", would_return: true, notes: "Great broth\n\nBusy" });
    expect(submission.dishes).toHaveLength(1);
    expect(submission.photos).toEqual([photo(1)]);
  });

  it("refers to a place already on the server by its id", () => {
    const place = { id: "srv-1", name: "Known Place" } as Place;
    const submission = draftToSubmission(visitDraftReducer(EMPTY_VISIT_DRAFT, { type: "place-chosen", place: { kind: "saved", place } }), CONTEXT);
    expect(submission.place).toEqual({ kind: "server", place_id: "srv-1" });
  });

  it("keeps empty notes as null and refuses a draft with no place", () => {
    const withPlace = visitDraftReducer(EMPTY_VISIT_DRAFT, { type: "place-chosen", place: NEW_PLACE });
    expect(draftToSubmission(withPlace, CONTEXT).visit.notes).toBeNull();
    expect(() => draftToSubmission(EMPTY_VISIT_DRAFT, CONTEXT)).toThrow("A visit needs a place");
  });
});

describe("text the server would refuse", () => {
  it("turns control characters in a name into spaces, so a row is never refused for good", () => {
    expect(singleLine("Sample\u0000 Noodle\u0007\nHouse\t ")).toBe("Sample Noodle House");
  });

  it("keeps line breaks and tabs in notes, and drops the other control characters", () => {
    expect(noteText("One\ttab\nTwo\u0000\u0085 lines")).toBe("One\ttab\nTwo lines");
  });
});

describe("places the owner can pick", () => {
  it("keeps the OpenStreetMap element's own position, not the phone's", () => {
    expect(candidateRequest(CANDIDATE, "place-1")).toMatchObject({ provider: "osm", provider_ref: "node/1", lat: 10.123, lng: 20.456 });
  });

  it("saves a typed-in place with no position: the phone's is never attached to it", () => {
    const input = { name: " Corner Cafe ", address: "", cuisine: "cafe" };
    expect(manualRequest(input, "place-2")).toMatchObject({ provider: "manual", name: "Corner Cafe", address: null, lat: null, lng: null });
  });

  it("finds the owner's own places by name, ignoring case", () => {
    const places = ["Sample Noodle House", "Corner Cafe", "Noodle Bar"].map((name) => ({ id: name, name }) as Place);
    expect(matchingPlaces(places, " NOODLE ").map((place) => place.name)).toEqual(["Sample Noodle House", "Noodle Bar"]);
    expect(matchingPlaces(places, "")).toHaveLength(3);
    expect(matchingPlaces(Array.from({ length: 9 }, (_, index) => ({ name: `Place ${index}` })), "place")).toHaveLength(OWN_PLACES_SHOWN);
  });
});
