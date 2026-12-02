import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { WEB_BASE_URL } from "../src/constants/api";
import { store } from "../src/lib/store";
import { GAMES, LINEUPS, MAPS, MIRAGE } from "../test-support/gameFixtures";
import { renderApp } from "../test-support/renderApp";
import { propValues } from "../test-support/renderedProps";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const ok = (data: unknown) => () => ({ status: 200, data });
const missing = () => ({ status: 404, data: { detail: "Not found" } });
const LINEUP_ID = "0b0e7a52-62f4-4f0c-9c0f-6a1d2f6d3a11";

const API = {
  "GET /games": ok(GAMES),
  "GET /games/cs2/maps": ok(MAPS),
  "GET /games/cs2/maps/mirage": ok(MIRAGE),
  "GET /lineups": ok(LINEUPS),
};

beforeEach(() => {
  openURL.mockClear();
  store.dispatch(baseApi.util.resetApiState());
});

describe("a link to a game that doesn't exist", () => {
  it("says so, with a way back and no connection advice", async () => {
    serve({ ...API, "GET /games/no-such-game/maps": missing });
    await renderApp("/no-such-game");
    expect(await screen.findByText("We couldn't find that game")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to games" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByText(/connection/i)).toBeNull();
  });

  it("goes back to the games", async () => {
    serve({ ...API, "GET /games/no-such-game/maps": missing });
    await renderApp("/no-such-game");
    await fireEvent.press(await screen.findByRole("button", { name: "Back to games" }));
    expect(await screen.findByRole("button", { name: "Counter-Strike 2, Utility lineups by map" })).toBeTruthy();
  });
});

describe("a link to a map that doesn't exist", () => {
  it("says so, with a way back and no connection advice", async () => {
    serve({ ...API, "GET /games/cs2/maps/nope": missing });
    await renderApp("/cs2/nope");
    expect(await screen.findByText("We couldn't find that map")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to maps" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("titles the map from the maps list the app already has, not from its address", async () => {
    serve({ ...API, "GET /games/cs2/maps/dust2": () => ({ status: 500, data: null }) });
    await renderApp("/cs2");
    await fireEvent.press(await screen.findByRole("button", { name: "Dust II" }));
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
    expect(propValues(screen.toJSON(), "title")).toContain("Dust II");
    expect(screen.queryByText("Map")).toBeNull();
  });
});

describe("a link to a companion game", () => {
  it("opens its website page instead of an empty maps screen", async () => {
    const sent = serve(API);
    await renderApp("/wow-forever");
    await waitFor(() => expect(openURL).toHaveBeenCalledWith(`${WEB_BASE_URL}/wow-forever`));
    expect(sent.some((request) => request.route.includes("/games/wow-forever/maps"))).toBe(false);
    expect(await screen.findByRole("link", { name: /^WoW Forever/ })).toBeTruthy();
  });
});

describe("a link to a lineup", () => {
  it("says so, with a way back, when the server has no such lineup", async () => {
    serve({ ...API, [`GET /lineups/${LINEUP_ID}`]: missing });
    await renderApp(`/lineups/${LINEUP_ID}`);
    expect(await screen.findByText("We couldn't find that lineup")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(openURL).not.toHaveBeenCalled();
  });

  it("says when the link isn't a lineup's", async () => {
    serve(API);
    await renderApp("/lineups/not-an-id");
    expect(await screen.findByText("We couldn't find that lineup")).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
  });
});
