import { baseApi } from "@platform/core/store/baseApi";
import { SHOWING_LAST_LOADED_MESSAGE } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { Linking, StyleSheet } from "react-native";
import { store } from "../src/lib/store";
import { GAMES, LINEUP_IDS, LINEUPS, MAPS, MIRAGE, OTHER_COMPANION } from "../test-support/gameFixtures";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { renderApp } from "../test-support/renderApp";
import { CARD_TITLE_MAX_FONT_SCALE } from "../src/constants/mapBoardLayout";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const CS2_CARD = "Counter-Strike 2, Utility lineups by map";
const WOW_CARD = "World of Warcraft: Forever, Your character, Spellbook, Classes & more";
const OTHERS_FAILED = "Couldn't load the other games. Check your connection and try again. WoW Forever works offline.";
const never = () => new Promise<never>(() => undefined);
const unreachable = () => {
  throw Object.assign(new Error("Network Error"), { isAxiosError: true });
};
const cardLabels = () => within(screen.getByTestId("games-list")).getAllByRole("button", { name: /, / }).map((card) => card.props.accessibilityLabel);
const ok = (data: unknown) => () => ({ status: 200, data });

async function openFilters(): Promise<void> {
  await fireEvent.press(await screen.findByRole("button", { name: /^Filters/ }));
}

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

describe("the Games tab", () => {
  it("lists every game with what it offers", async () => {
    serve(API);
    await renderApp();
    expect(await screen.findByRole("button", { name: CS2_CARD })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Valorant, Utility lineups by map" })).toBeTruthy();
  });

  it("lists WoW Forever with the pages the app has, and links nowhere outside the app", async () => {
    serve(API);
    await renderApp();
    await screen.findByRole("button", { name: CS2_CARD });
    expect(screen.getByRole("button", { name: WOW_CARD })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(openURL).not.toHaveBeenCalled();
  });

  it("leaves out a companion game the app has no screens for", async () => {
    serve({ ...API, "GET /games": ok([...GAMES, OTHER_COMPANION]) });
    await renderApp();
    await screen.findByRole("button", { name: CS2_CARD });
    expect(screen.queryByText(OTHER_COMPANION.name)).toBeNull();
  });

  it("lists the games in the server's order with WoW Forever last, and only once", async () => {
    serve(API);
    await renderApp();
    await screen.findByRole("button", { name: CS2_CARD });
    expect(cardLabels()).toEqual([CS2_CARD, "Valorant, Utility lineups by map", WOW_CARD]);
  });

  it("opens WoW Forever on a first launch with no connection", async () => {
    serve({ "GET /games": unreachable });
    await renderApp();
    expect(await screen.findByText(OTHERS_FAILED)).toBeTruthy();
    expect(cardLabels()).toEqual([WOW_CARD]);
    await fireEvent.press(screen.getByRole("button", { name: WOW_CARD }));
    expect(await screen.findByTestId("wow-menu")).toBeTruthy();
  });

  it("offers WoW Forever under the placeholder while the other games load", async () => {
    serve({ "GET /games": never });
    await renderApp();
    expect(await screen.findByRole("progressbar", { name: "Loading games" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: WOW_CARD }));
    expect(await screen.findByTestId("wow-menu")).toBeTruthy();
  });

  it("says when the other games can't load, and tries again on request", async () => {
    let answer: (reply: { status: number; data: unknown }) => void = () => undefined;
    let attempts = 0;
    serve({
      ...API,
      "GET /games": () => (++attempts === 1 ? { status: 500, data: null } : new Promise((resolve) => (answer = resolve))),
    });
    await renderApp();
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Trying again…", busy: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: WOW_CARD })).toBeTruthy();
    await act(async () => answer({ status: 200, data: GAMES }));
    expect(await screen.findByRole("button", { name: CS2_CARD })).toBeTruthy();
    expect(attempts).toBe(2);
    expect(screen.queryByText(OTHERS_FAILED)).toBeNull();
  });

  async function pullToRefresh(): Promise<void> {
    await act(async () => {
      await screen.getByTestId("games-list").props.refreshControl.props.onRefresh();
    });
  }

  it("keeps the cards, and says they are the last loaded, when a refresh fails", async () => {
    let attempts = 0;
    serve({ ...API, "GET /games": () => (++attempts === 1 ? { status: 200, data: GAMES } : { status: 500, data: null }) });
    await renderApp();
    await screen.findByRole("button", { name: CS2_CARD });
    await pullToRefresh();
    expect(await screen.findByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
    expect(cardLabels()).toEqual([CS2_CARD, "Valorant, Utility lineups by map", WOW_CARD]);
    expect(screen.queryByText(OTHERS_FAILED)).toBeNull();
    expect(screen.queryByRole("progressbar", { name: "Loading games" })).toBeNull();
  });

  it("keeps WoW Forever alone under the notice when a refresh of an empty list fails", async () => {
    let attempts = 0;
    serve({ ...API, "GET /games": () => (++attempts === 1 ? { status: 200, data: [] } : { status: 500, data: null }) });
    await renderApp();
    await screen.findByRole("button", { name: WOW_CARD });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    await pullToRefresh();
    expect(await screen.findByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
    expect(attempts).toBe(2);
    expect(cardLabels()).toEqual([WOW_CARD]);
    expect(screen.queryByText(OTHERS_FAILED)).toBeNull();
    expect(screen.queryByRole("progressbar", { name: "Loading games" })).toBeNull();
  });

  it("shows WoW Forever alone when the server lists no games", async () => {
    serve({ ...API, "GET /games": ok([]) });
    await renderApp();
    expect(await screen.findByRole("button", { name: WOW_CARD })).toBeTruthy();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(screen.queryByRole("progressbar", { name: "Loading games" })).toBeNull();
    expect(cardLabels()).toEqual([WOW_CARD]);
  });
});

describe("the Games tab's placeholder", () => {
  const HIDDEN = { includeHiddenElements: true };

  it("sizes each bar by a line of the card's own text, so WoW Forever doesn't move when the cards arrive at any text size", async () => {
    serve({ "GET /games": never });
    await renderApp();
    await screen.findByRole("progressbar", { name: "Loading games" });
    for (const [line, text] of [
      ["name", "World of Warcraft: Forever"],
      ["tagline", "Your character, Spellbook, Classes & more"],
    ]) {
      const { fontSize, lineHeight } = StyleSheet.flatten(screen.getByText(text).props.style);
      const sizers = screen.getAllByTestId(`game-skeleton-${line}-size`, HIDDEN);
      expect(sizers).toHaveLength(2);
      for (const sizer of sizers) {
        expect(sizer).toHaveStyle({ fontSize, lineHeight });
        // Left to scale with the phone's text size, as the card's text is.
        expect(sizer.props.allowFontScaling).not.toBe(false);
      }
      for (const bar of screen.getAllByTestId(`game-skeleton-${line}`, HIDDEN)) expect(bar).toHaveStyle({ height: "100%" });
    }
  });
});

describe("a game's maps", () => {
  it("shows its maps under the game's name", async () => {
    serve(API);
    await renderApp();
    await fireEvent.press(await screen.findByRole("button", { name: CS2_CARD }));
    expect(await screen.findByRole("button", { name: "Mirage" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dust II" })).toBeTruthy();
    expect(screen.getByText("Dust II")).not.toHaveStyle({ textTransform: "capitalize" });
    expect(screen.getByRole("button", { name: "Nuke" })).toBeTruthy();
  });

  it("says so when the game has no maps", async () => {
    serve({ ...API, "GET /games/cs2/maps": ok([]) });
    await renderApp("/cs2");
    expect(await screen.findByText("No maps yet")).toBeTruthy();
  });

  it("offers a retry when the maps can't load", async () => {
    let attempts = 0;
    serve({ ...API, "GET /games/cs2/maps": () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: MAPS }) });
    await renderApp("/cs2");
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Mirage" })).toBeTruthy();
  });
});

describe("at a large text size", () => {
  const LARGE_TEXT = 2;
  /** Whether a map's card shares a row with another: the grid wraps each row of a many-column list in a row View. */
  function isBesideAnotherMap(name: string): boolean {
    for (let node = screen.getByRole("button", { name }).parent; node && node !== screen.getByTestId("maps-grid"); node = node.parent) {
      if (StyleSheet.flatten(node.props.style)?.flexDirection === "row") return true;
    }
    return false;
  }

  it("keeps a game's name from outgrowing its card, so a one-word name isn't broken mid-word", async () => {
    setFontScale(LARGE_TEXT);
    serve(API);
    await renderApp();
    await screen.findByRole("button", { name: CS2_CARD });
    expect(screen.getByText("Valorant").props.maxFontSizeMultiplier).toBe(CARD_TITLE_MAX_FONT_SCALE);
    expect(screen.getByText("Counter-Strike 2").props.maxFontSizeMultiplier).toBe(CARD_TITLE_MAX_FONT_SCALE);
  });

  it("lists the maps one to a row and keeps each name from outgrowing its card", async () => {
    setFontScale(LARGE_TEXT);
    serve(API);
    await renderApp("/cs2");
    expect(await screen.findByRole("button", { name: "Mirage" })).toBeTruthy();
    expect(isBesideAnotherMap("Mirage")).toBe(false);
    expect(screen.getByText("Mirage").props.maxFontSizeMultiplier).toBe(CARD_TITLE_MAX_FONT_SCALE);
  });

  it("keeps two maps to a row at the default text size", async () => {
    serve(API);
    await renderApp("/cs2");
    expect(await screen.findByRole("button", { name: "Mirage" })).toBeTruthy();
    expect(isBesideAnotherMap("Mirage")).toBe(true);
  });

  it("draws the map placeholder one to a row too", async () => {
    setFontScale(LARGE_TEXT);
    serve({ ...API, "GET /games/cs2/maps": () => new Promise<never>(() => undefined) });
    await renderApp("/cs2");
    expect(await screen.findByRole("progressbar", { name: "Loading maps" })).toBeTruthy();
    expect(screen.getAllByTestId("map-skeleton-card")).toHaveLength(3);
  });
});

describe("a map's lineups", () => {
  it("groups them by the zone they land in, A Site before Mid", async () => {
    serve(API);
    await renderApp("/cs2/mirage");
    expect(await screen.findByRole("header", { name: "A Site (2)" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Mid (1)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "A Site from Ramp, Smoke, T, Jumpthrow" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "A Site from Palace, Flash, CT" })).toBeTruthy();
  });

  it("opens a lineup on its own screen", async () => {
    serve({ ...API, [`GET /lineups/${LINEUP_IDS[2]}`]: ok(LINEUPS[2]) });
    await renderApp("/cs2/mirage");
    await fireEvent.press(await screen.findByRole("button", { name: /^Mid from Spawn/ }));
    expect(await screen.findByTestId("lineup-detail")).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
  });

  it("asks the server for one side when a side is picked, as the website does", async () => {
    const sent = serve({ ...API, "GET /lineups": (_body, params) => ({ status: 200, data: params.side === "side_b" ? [LINEUPS[1]] : LINEUPS }) });
    await renderApp("/cs2/mirage");
    await fireEvent.press(await screen.findByRole("radio", { name: "CT" }));
    expect(await screen.findByRole("header", { name: "A Site (1)" })).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Mid (1)" })).toBeNull();
    expect(sent.filter((request) => request.route === "GET /lineups").some((request) => request.params.side === "side_b")).toBe(true);
  });

  it("asks for one utility when its chip is picked", async () => {
    const sent = serve(API);
    await renderApp("/cs2/mirage");
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Utility: Flash" }));
    await screen.findByRole("checkbox", { name: "Utility: Flash", checked: true });
    expect(sent.some((request) => request.route === "GET /lineups" && request.params.utility_type_slugs === "flash")).toBe(true);
  });

  it("narrows to one zone from its chip and clears it again", async () => {
    serve(API);
    await renderApp("/cs2/mirage");
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Area: Mid (1)" }));
    expect(screen.queryByRole("header", { name: "A Site (2)" })).toBeNull();
    expect(screen.getByRole("header", { name: "Mid (1)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Area: Mid (1)" }));
    expect(await screen.findByRole("header", { name: "A Site (2)" })).toBeTruthy();
  });

  it("says why nothing shows, and clears the filters", async () => {
    serve({ ...API, "GET /lineups": (_body, params) => ({ status: 200, data: params.side === "side_b" ? [] : LINEUPS }) });
    await renderApp("/cs2/mirage");
    await fireEvent.press(await screen.findByRole("radio", { name: "CT" }));
    expect(await screen.findByText("No CT lineups on this map.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("header", { name: "A Site (2)" })).toBeTruthy();
  });

  it("says so when the map has no lineups yet", async () => {
    serve({ ...API, "GET /lineups": ok([]) });
    await renderApp("/cs2/mirage");
    expect(await screen.findByText("No lineups on Mirage yet.")).toBeTruthy();
  });

  it("offers a retry when the map can't load", async () => {
    let attempts = 0;
    serve({ ...API, "GET /games/cs2/maps/mirage": () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: MIRAGE }) });
    await renderApp("/cs2/mirage");
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("header", { name: "A Site (2)" })).toBeTruthy();
  });

  it("keeps the map and its filters when only the lineups fail", async () => {
    serve({ ...API, "GET /lineups": () => ({ status: 500, data: null }) });
    await renderApp("/cs2/mirage");
    expect(await screen.findByText("Couldn't load the lineups.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "CT" })).toBeTruthy();
  });
});
