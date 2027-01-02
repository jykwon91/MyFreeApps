import { DISH_NAME_MAX_LENGTH, MAX_DISHES_PER_VISIT, VISIT_NOTES_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { DishExtractionResponse } from "@myfoodlog/api-client/types/dish-extraction/dish-extraction-response";
import type { FinishDraft } from "../src/types/FinishDraft";
import type { VisitDraft } from "../src/types/VisitDraft";
import { VOICE_COPY } from "../src/constants/voice";
import { applyExtraction } from "../src/utils/applyExtraction";
import { extractFailureMessage } from "../src/utils/extractFailureMessage";
import { isNudgeRecord } from "../src/utils/isNudgeRecord";
import { joinNotes } from "../src/utils/joinNotes";
import { nudgeInputOf } from "../src/utils/nudgeInputOf";

const EMPTY: FinishDraft = { dishes: [], notes: "", wouldReturn: null };

function response(overrides: Partial<DishExtractionResponse> = {}): DishExtractionResponse {
  return { dishes: [{ name: "Sample noodles", reaction: "loved", order_again: true }], would_return: null, notes: null, ...overrides };
}

describe("suggestions from a voice memo", () => {
  it("become editable dishes, each with its own id, after the ones already there", () => {
    const first = { client_id: "mine", name: "Sample tea", reaction: null, order_again: null };

    const next = applyExtraction({ ...EMPTY, dishes: [first] }, response({ dishes: [{ name: " Sample\nnoodles ", reaction: "fine", order_again: null }, { name: "Sample soup", reaction: null, order_again: false }] }), 0);

    expect(next.added).toBe(2);
    expect(next.dishes.map((dish) => dish.name)).toEqual(["Sample tea", "Sample noodles", "Sample soup"]);
    expect(new Set(next.dishes.map((dish) => dish.client_id)).size).toBe(3);
    expect(next.dishes[1]).toMatchObject({ reaction: "fine", order_again: null });
  });

  it("drop a dish with no name and cut one that is too long", () => {
    const next = applyExtraction(EMPTY, response({ dishes: [{ name: "  ", reaction: null, order_again: null }, { name: "x".repeat(DISH_NAME_MAX_LENGTH + 50), reaction: null, order_again: null }] }), 0);

    expect(next.dishes).toHaveLength(1);
    expect(next.dishes[0].name).toHaveLength(DISH_NAME_MAX_LENGTH);
  });

  it("stop at what a visit holds, counting the dishes it already has", () => {
    const many = Array.from({ length: 5 }, (_unused, index) => ({ name: `Dish ${index}`, reaction: null, order_again: null }));

    const next = applyExtraction(EMPTY, response({ dishes: many }), MAX_DISHES_PER_VISIT - 2);

    expect(next.added).toBe(2);
  });

  it("add the notes after what is typed, never over it", () => {
    expect(applyExtraction({ ...EMPTY, notes: "Loud" }, response({ notes: "Busy at noon" }), 0).notes).toBe("Loud\nBusy at noon");
    expect(applyExtraction(EMPTY, response({ notes: "Busy at noon" }), 0).notes).toBe("Busy at noon");
    expect(applyExtraction({ ...EMPTY, notes: "Loud" }, response({ notes: null }), 0).notes).toBe("Loud");
  });

  it("answer would-you-go-back only while it is unanswered", () => {
    expect(applyExtraction(EMPTY, response({ would_return: "loved" }), 0).wouldReturn).toBe(true);
    expect(applyExtraction({ ...EMPTY, wouldReturn: false }, response({ would_return: "loved" }), 0).wouldReturn).toBe(false);
    expect(applyExtraction({ ...EMPTY, wouldReturn: false }, response({ would_return: null }), 0).wouldReturn).toBe(false);
  });

  it("maps loved to yes and skip to no, and never guesses for fine", () => {
    expect(applyExtraction(EMPTY, response({ would_return: "skip" }), 0).wouldReturn).toBe(false);
    expect(applyExtraction(EMPTY, response({ would_return: "fine" }), 0).wouldReturn).toBeNull();
    expect(applyExtraction(EMPTY, response({ would_return: null }), 0).wouldReturn).toBeNull();
  });

  it("says why an extraction failed from the server's code, not from a status alone", () => {
    const failure = (code: string) => ({ status: 429, data: { detail: { code } } });
    expect(extractFailureMessage(failure("daily_cap_reached"))).toBe(VOICE_COPY.extractLimit);
    expect(extractFailureMessage(failure("extraction_rate_limited"))).toBe(VOICE_COPY.extractRateLimited);
    expect(extractFailureMessage(failure("extraction_unavailable"))).toBe(VOICE_COPY.extractFailedKept);
    expect(extractFailureMessage({ status: 503, data: { detail: { code: "extraction_bad_reply" } } })).toBe(VOICE_COPY.extractFailedKept);
    expect(extractFailureMessage({ status: 503, data: { detail: { code: "extraction_not_configured" } } })).toBe(VOICE_COPY.extractFailedKept);
    expect(extractFailureMessage({ status: 429, data: {} })).toBe(VOICE_COPY.extractFailedKept);
    expect(extractFailureMessage(new Error("offline"))).toBe(VOICE_COPY.extractFailedKept);
  });
});

describe("joining notes", () => {
  it("keeps what holds and cuts what doesn't", () => {
    expect(joinNotes("a", "b")).toBe("a\nb");
    expect(joinNotes("", " b ")).toBe("b");
    expect(joinNotes("a", "   ")).toBe("a");
    expect(joinNotes("x".repeat(VISIT_NOTES_MAX_LENGTH - 2), "yyyyy")).toHaveLength(VISIT_NOTES_MAX_LENGTH);
  });
});

describe("what a reminder is made from", () => {
  const draftWith = (place: VisitDraft["place"]): VisitDraft => ({ place, reaction: null, dishes: [], photos: [], notes: "", wouldReturn: null });
  const request = { client_id: "c", provider: "osm" as const, provider_ref: "node/1", name: "Sample", address: null, cuisine: null };
  const saved = (overrides: Partial<Place>): Place => ({ id: "p", ...request, lat: 1, lng: 2, list_state: null, never_nudge: false, created_at: "x", updated_at: "x", ...overrides });
  const when = new Date(2026, 11, 30, 12);

  it("uses the restaurant's position, from a place to be created or one already saved", () => {
    expect(nudgeInputOf(draftWith({ kind: "new", request: { ...request, lat: 5, lng: 6 } }), "v", when)).toEqual({ visitClientId: "v", loggedAt: when, placeCoordinates: { latitude: 5, longitude: 6 }, neverNudge: false });
    expect(nudgeInputOf(draftWith({ kind: "saved", place: saved({}) }), "v", when)?.placeCoordinates).toEqual({ latitude: 1, longitude: 2 });
  });

  it("has no position for a place typed in, and carries a saved place's never-remind setting", () => {
    expect(nudgeInputOf(draftWith({ kind: "new", request: { ...request, lat: null, lng: null } }), "v", when)?.placeCoordinates).toBeNull();
    expect(nudgeInputOf(draftWith({ kind: "saved", place: saved({ lat: null, lng: null, never_nudge: true }) }), "v", when)).toMatchObject({ placeCoordinates: null, neverNudge: true });
  });

  it("is none without a place", () => {
    expect(nudgeInputOf(draftWith(null), "v", when)).toBeNull();
  });
});

describe("a reminder read back from the phone", () => {
  const valid = { visitClientId: "v", loggedAt: "2026-12-30T12:00:00.000Z", mode: "timed", notificationId: null, expiresAt: "2026-12-31T12:00:00.000Z" };

  it("is trusted only when every field is as this version writes it", () => {
    expect(isNudgeRecord(valid)).toBe(true);
    expect(isNudgeRecord({ ...valid, notificationId: "n1" })).toBe(true);
    expect(isNudgeRecord({ ...valid, mode: "other" })).toBe(false);
    expect(isNudgeRecord({ ...valid, visitClientId: 1 })).toBe(false);
    expect(isNudgeRecord({ ...valid, notificationId: undefined })).toBe(false);
    expect(isNudgeRecord(null)).toBe(false);
    expect(isNudgeRecord("text")).toBe(false);
  });
});
