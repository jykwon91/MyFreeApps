import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { placesApi } from "../store/placesApi";
import { searchApi } from "../store/searchApi";
import { visitsApi } from "../store/visitsApi";
import { forgetRequests, installFakeServer, makeFoodLogStore, requestsSeen, serveWith } from "./support/fakeServer";

const LOOKUP = { items: [{ provider: "osm", provider_ref: "node/1", name: "Sample Noodle House", address: null, cuisine: null, lat: 1, lng: 2 }], attribution: "© OpenStreetMap contributors" };
const EMPTY_PAGE = { items: [], has_more: false, next_cursor: null };

beforeAll(installFakeServer);
beforeEach(forgetRequests);

describe("place lookups", () => {
  it("asks for nearby places by the coordinates of this one tap, and answers with what OpenStreetMap had and its attribution", async () => {
    serveWith(() => ({ status: 200, data: LOOKUP }));
    const store = makeFoodLogStore();

    const found = await store.dispatch(placesApi.endpoints.findNearbyPlaces.initiate({ lat: 10.5, lng: 20.5 })).unwrap();

    expect(requestsSeen()).toMatchObject([{ method: "GET", url: "/places/nearby", params: { lat: 10.5, lng: 20.5 } }]);
    expect(found.attribution).toBe("© OpenStreetMap contributors");
  });

  it("asks again on a second tap instead of answering from a cache", async () => {
    serveWith(() => ({ status: 200, data: LOOKUP }));
    const store = makeFoodLogStore();
    const args = { lat: 10.5, lng: 20.5 };

    await store.dispatch(placesApi.endpoints.findNearbyPlaces.initiate(args)).unwrap();
    await store.dispatch(placesApi.endpoints.findNearbyPlaces.initiate(args)).unwrap();

    expect(requestsSeen()).toHaveLength(2);
  });

  it("searches by the typed words alone, with no position", async () => {
    serveWith(() => ({ status: 200, data: LOOKUP }));
    const store = makeFoodLogStore();

    await store.dispatch(placesApi.endpoints.searchPlaces.initiate("noodle")).unwrap();

    expect(requestsSeen()).toMatchObject([{ method: "GET", url: "/places/search", params: { q: "noodle" } }]);
    expect(requestsSeen()[0].params).not.toHaveProperty("lat");
  });

  it("surfaces the status of a refused lookup, so the screen can tell the daily limit from an outage", async () => {
    serveWith(() => ({ status: 429, data: { detail: "Daily place lookup limit reached" } }));
    const store = makeFoodLogStore();

    await expect(store.dispatch(placesApi.endpoints.searchPlaces.initiate("noodle")).unwrap()).rejects.toMatchObject({ status: 429 });
  });
});

describe("lists", () => {
  it("lists the go-back places, starting from the first page", async () => {
    serveWith(() => ({ status: 200, data: EMPTY_PAGE }));
    const store = makeFoodLogStore();

    const query = store.dispatch(placesApi.endpoints.listPlaces.initiate({ listState: "go_back" }));
    await query;

    expect(requestsSeen()[0]).toMatchObject({ url: "/places", params: { list_state: "go_back", limit: 50 } });
    expect(requestsSeen()[0].params?.cursor).toBeUndefined();
    query.unsubscribe();
  });

  it("asks for the next page by the cursor the last one gave", async () => {
    serveWith(() => ({ status: 200, data: { ...EMPTY_PAGE, has_more: true, next_cursor: "c2" } }));
    const store = makeFoodLogStore();

    const query = store.dispatch(placesApi.endpoints.listPlaces.initiate({}));
    await query;
    await store.dispatch(placesApi.endpoints.listPlaces.initiate({}, { direction: "forward", subscribe: false }));

    expect(requestsSeen()[1].params?.cursor).toBe("c2");
    query.unsubscribe();
  });

  it("lists one place's visits", async () => {
    serveWith(() => ({ status: 200, data: EMPTY_PAGE }));
    const store = makeFoodLogStore();

    const query = store.dispatch(visitsApi.endpoints.listVisits.initiate({ placeId: "p1" }));
    await query;

    expect(requestsSeen()[0]).toMatchObject({ url: "/visits", params: { place_id: "p1", limit: 20 } });
    query.unsubscribe();
  });

  it("searches dishes and visits, narrowed to loved ones when asked", async () => {
    serveWith(() => ({ status: 200, data: EMPTY_PAGE }));
    const store = makeFoodLogStore();

    const query = store.dispatch(searchApi.endpoints.searchVisits.initiate({ q: "noodle", reaction: "loved" }));
    await query;

    expect(requestsSeen()[0]).toMatchObject({ url: "/search", params: { q: "noodle", reaction: "loved" } });
    query.unsubscribe();
  });
});

describe("saving a visit", () => {
  it("reloads the places lists, which its would_return may have moved a place between", async () => {
    serveWith((request) => (request.method === "POST" ? { status: 201, data: { id: "v" } } : { status: 200, data: EMPTY_PAGE }));
    const store = makeFoodLogStore();
    const places = store.dispatch(placesApi.endpoints.listPlaces.initiate({}));
    await places;
    const before = requestsSeen().filter((request) => request.url === "/places").length;

    await store.dispatch(visitsApi.endpoints.createVisit.initiate({ client_id: "v1", place_id: "p", visited_at: "2026-12-30T18:00:00Z", local_tz: "UTC", left_at: null, reaction: null, would_return: false, notes: null })).unwrap();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(requestsSeen().filter((request) => request.url === "/places").length).toBeGreaterThan(before);
    places.unsubscribe();
  });
});

describe("finishing a visit", () => {
  it("sends only the fields changed to PATCH /visits/{id}, and reloads the visit and place lists", async () => {
    serveWith((request) => (request.method === "PATCH" ? { status: 200, data: { id: "v1" } } : { status: 200, data: EMPTY_PAGE }));
    const store = makeFoodLogStore();
    const places = store.dispatch(placesApi.endpoints.listPlaces.initiate({}));
    await places;
    const before = requestsSeen().filter((request) => request.url === "/places").length;

    await store.dispatch(visitsApi.endpoints.updateVisit.initiate({ visitId: "v1", changes: { would_return: true } })).unwrap();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(requestsSeen().find((request) => request.method === "PATCH")).toMatchObject({ url: "/visits/v1", data: { would_return: true } });
    expect(requestsSeen().filter((request) => request.url === "/places").length).toBeGreaterThan(before);
    places.unsubscribe();
  });

  it("posts the transcript, and only the transcript and place name, to extract dishes, and answers with suggestions", async () => {
    const suggestions = { dishes: [{ name: "Sample noodles", reaction: "loved", order_again: true }], would_return: true, notes: null };
    serveWith(() => ({ status: 200, data: suggestions }));
    const store = makeFoodLogStore();

    const answer = await store.dispatch(visitsApi.endpoints.extractDishes.initiate({ transcript: "the noodles were great", place_name: "Sample Noodle House" })).unwrap();

    expect(requestsSeen()).toMatchObject([{ method: "POST", url: "/visits/extract-dishes", data: { transcript: "the noodles were great", place_name: "Sample Noodle House" } }]);
    expect(answer).toEqual(suggestions);
  });

  it("surfaces the status of a refused extraction, so the screen can tell the daily limit from an outage", async () => {
    serveWith(() => ({ status: 429, data: { detail: "limit" } }));
    const store = makeFoodLogStore();

    await expect(store.dispatch(visitsApi.endpoints.extractDishes.initiate({ transcript: "x" })).unwrap()).rejects.toMatchObject({ status: 429 });
  });
});
