import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { TEST_IDS } from "../src/constants/testIds";
import NowScreen from "../src/features/now/NowScreen";
import PlaceDetailScreen from "../src/features/places/PlaceDetailScreen";
import PlacesScreen from "../src/features/places/PlacesScreen";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }), Stack: { Screen: () => null } }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

const PLACE = {
  id: "p1", client_id: "c1", provider: "osm", provider_ref: "node/1", name: "Sample Noodle House", address: "1 Example Street", cuisine: "noodle",
  lat: 10.123, lng: 20.456, list_state: null, never_nudge: false, created_at: "2026-12-30T18:00:00Z", updated_at: "2026-12-30T18:00:00Z",
};
const VISIT = {
  id: "v1", client_id: "vc1", place_id: "p1", visited_at: "2026-12-30T18:00:00Z", local_tz: "America/Chicago", left_at: null, reaction: "loved",
  would_return: true, notes: "Busy at noon", nudge_sent_at: null, nudge_dismissed_at: null, created_at: "2026-12-30T18:00:00Z", updated_at: "2026-12-30T18:00:00Z",
};
const DISH = { id: "d1", client_id: "dc1", visit_id: "v1", name: "Sample noodles", reaction: "loved", order_again: null, source: "manual", created_at: "x", updated_at: "x" };
const PHOTO = { id: "m1", client_id: "mc1", visit_id: "v1", dish_id: null, content_type: "image/jpeg", size_bytes: 1, taken_at: null, status: "ready", url: "https://files.test/a.jpg", thumb_url: "https://files.test/a-thumb.jpg", expires_at: null, created_at: "x" };
const CARD = { ...VISIT, place_name: PLACE.name, dishes: [DISH], media: [PHOTO] };
const PAGE = <T,>(items: T[]) => ({ status: 200, data: { items, next_cursor: null } });

let sent: SentRequest[];

function serveLibrary(overrides: Parameters<typeof serve>[0] = {}): void {
  sent = serve({
    "GET /places": () => PAGE([PLACE]),
    "GET /places/p1": () => ({ status: 200, data: PLACE }),
    "PATCH /places/p1": (body) => ({ status: 200, data: { ...PLACE, ...body } }),
    "GET /visits": () => PAGE([CARD]),
    "GET /search": () => PAGE([{ dish_id: "d1", dish_name: "Sample noodles", dish_reaction: "loved", visit_id: "v1", visited_at: VISIT.visited_at, visit_reaction: "loved", place_id: "p1", place_name: PLACE.name }]),
    ...overrides,
  });
}

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("Now, with visits on the server", () => {
  it("shows the recent visit with its place, dishes, notes and photo", async () => {
    serveLibrary();
    await renderScreen(<NowScreen />);
    expect(await screen.findByTestId(TEST_IDS.visitCard("v1"))).toBeTruthy();
    expect(await screen.findByText("Sample noodles · Loved it")).toBeTruthy();
    expect(screen.getByText("Busy at noon")).toBeTruthy();
    expect(await screen.findByTestId("visit-photo-m1")).toBeTruthy();
    expect(screen.getByText("Sample Noodle House")).toBeTruthy();
    expect(sent.map((request) => request.route)).toEqual(["GET /visits"]);
  });

  it("says the visits couldn't load, with Try again, instead of an empty screen", async () => {
    serveLibrary({ "GET /visits": () => ({ status: 500, data: {} }) });
    await renderScreen(<NowScreen />);
    expect(await screen.findByText("Couldn't load your recent visits.")).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Nothing logged yet" })).toBeNull();
  });
});

describe("Places", () => {
  it("lists the places, and asks for the go-back list when that is chosen", async () => {
    serveLibrary();
    await renderScreen(<PlacesScreen />);
    expect(await screen.findByText("Sample Noodle House")).toBeTruthy();
    await fireEvent.press(screen.getByText("Go back"));
    await waitFor(() => expect(sent.some((request) => request.route === "GET /places" && request.params.list_state === "go_back")).toBe(true));
  });

  it("searches dishes, notes and places once the owner stops typing, and can limit it to loved", async () => {
    serveLibrary();
    await renderScreen(<PlacesScreen />);
    await screen.findByText("Sample Noodle House");
    await fireEvent.changeText(screen.getByLabelText("Search your visits"), "noodle");
    expect(await screen.findByText("Sample noodles")).toBeTruthy();
    expect(sent.find((request) => request.route === "GET /search")?.params).toMatchObject({ q: "noodle" });
    await fireEvent.press(screen.getByText("Loved only"));
    await waitFor(() => expect(sent.some((request) => request.route === "GET /search" && request.params.reaction === "loved")).toBe(true));
  });
});

describe("a place", () => {
  it("shows its visits, and credits OpenStreetMap only for a place that came from it", async () => {
    serveLibrary();
    await renderScreen(<PlaceDetailScreen placeId="p1" />);
    expect(await screen.findByText("© OpenStreetMap contributors")).toBeTruthy();
    expect(await screen.findByTestId(TEST_IDS.visitCard("v1"))).toBeTruthy();
    expect(sent.find((request) => request.route === "GET /visits")?.params).toMatchObject({ place_id: "p1" });
  });

  it("puts the place on the go-back list and tells the owner", async () => {
    serveLibrary();
    await renderScreen(<PlaceDetailScreen placeId="p1" />);
    await fireEvent.press(await screen.findByText("Go back"));
    await waitFor(() => expect(sent.find((request) => request.route === "PATCH /places/p1")?.body).toEqual({ list_state: "go_back" }));
    expect(await screen.findByRole("alert", { name: "List updated." })).toBeTruthy();
  });

  it("does not credit OpenStreetMap for a place the owner typed in", async () => {
    serveLibrary({ "GET /places/p1": () => ({ status: 200, data: { ...PLACE, provider: "manual", provider_ref: null } }) });
    await renderScreen(<PlaceDetailScreen placeId="p1" />);
    await screen.findByText("Sample Noodle House", { exact: false });
    expect(screen.queryByText("© OpenStreetMap contributors")).toBeNull();
  });
});
