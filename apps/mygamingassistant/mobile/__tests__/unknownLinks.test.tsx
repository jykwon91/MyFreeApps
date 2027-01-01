import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { store } from "../src/lib/store";
import { GAMES, LINEUPS, MAPS, MIRAGE, OTHER_COMPANION } from "../test-support/gameFixtures";
import { renderApp } from "../test-support/renderApp";
import { countHostType, propValues } from "../test-support/renderedProps";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const ok = (data: unknown) => () => ({ status: 200, data });
const missing = () => ({ status: 404, data: { detail: "Not found" } });
const REFRESH_CONTROL = "RCTRefreshControl";
// The Games tab stays mounted under whatever opens above it, and its list pulls to refresh.
const GAMES_TAB_REFRESH_CONTROLS = 1;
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
  it("a lineup game's maps pull to refresh (the control the companion notice must not have)", async () => {
    serve(API);
    await renderApp("/cs2");
    await screen.findByRole("button", { name: "Mirage" });
    expect(countHostType(screen.toJSON(), REFRESH_CONTROL)).toBe(GAMES_TAB_REFRESH_CONTROLS + 1);
  });

  it("says the game isn't in the app yet and opens no website", async () => {
    serve({ ...API, "GET /games": ok([...GAMES, OTHER_COMPANION]), "GET /games/farm-valley/maps": missing });
    await renderApp("/farm-valley");
    expect(await screen.findByText("Farm Valley isn't in the app yet")).toBeTruthy();
    expect(propValues(screen.toJSON(), "title")).toContain("Farm Valley");
    expect(countHostType(screen.toJSON(), REFRESH_CONTROL)).toBe(GAMES_TAB_REFRESH_CONTROLS);
    expect(screen.getByText("The app has utility lineups for now.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to games" })).toBeTruthy();
    expect(screen.queryByText("We couldn't find that game")).toBeNull();
    expect(openURL).not.toHaveBeenCalled();
  });

  it("names the game generically until the games list has loaded", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    serve({
      ...API,
      "GET /games": async () => {
        await gate;
        return { status: 200, data: [...GAMES, OTHER_COMPANION] };
      },
      "GET /games/farm-valley/maps": missing,
    });
    await renderApp("/farm-valley");
    expect(propValues(screen.toJSON(), "title")).toContain("Maps");
    release();
    expect(await screen.findByText("Farm Valley isn't in the app yet")).toBeTruthy();
  });
});

/** An operator-only page of the website: it has no screen in the app, and the public app has no sign-in to give it one. */
const UNBUILT_WOW_PAGE = "/wow-forever/triage";

describe("a link to a WoW page the app doesn't have", () => {
  it("says so under the game's name, without asking for a map or lineups", async () => {
    const sent = serve(API);
    await renderApp(UNBUILT_WOW_PAGE);
    expect(await screen.findByText("That page isn't in the app yet")).toBeTruthy();
    expect(screen.getByText("Here's what WoW Forever has in the app so far.")).toBeTruthy();
    expect(propValues(screen.toJSON(), "title")).toContain("WoW Forever");
    expect(propValues(screen.toJSON(), "title")).not.toContain("Map");
    expect(countHostType(screen.toJSON(), REFRESH_CONTROL)).toBe(GAMES_TAB_REFRESH_CONTROLS);
    expect(screen.queryByText("We couldn't find that map")).toBeNull();
    expect(sent.some((request) => request.route.startsWith("GET /games/wow-forever") || request.route === "GET /lineups")).toBe(false);
    expect(openURL).not.toHaveBeenCalled();
  });

  it("opens the WoW menu in the app", async () => {
    serve(API);
    await renderApp(UNBUILT_WOW_PAGE);
    await fireEvent.press(await screen.findByRole("button", { name: "Open WoW Forever" }));
    expect(await screen.findByTestId("wow-menu")).toBeTruthy();
    expect(screen.queryByText("That page isn't in the app yet")).toBeNull();
    expect(openURL).not.toHaveBeenCalled();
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
