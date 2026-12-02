import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { store } from "../src/lib/store";
import { CS2, GAMES, LINEUP_IDS, LINEUPS, MAPS, MIRAGE, PACKAGE_IDS, PACKAGES, VALORANT, VALORANT_MAPS } from "../test-support/gameFixtures";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const ok = (data: unknown) => () => ({ status: 200, data });
const A_EXEC_CARD = "Full A exec, Counter-Strike 2 · Mirage · T · 2 lineups";
const PISTOL_CARD = "Pistol round, Valorant · Ascent · Both sides · 0 lineups";

const API = {
  "GET /games": ok(GAMES),
  "GET /games/cs2/maps": ok(MAPS),
  "GET /games/valorant/maps": ok(VALORANT_MAPS),
  "GET /lineup-packages": ok(PACKAGES),
  [`GET /lineup-packages/${PACKAGE_IDS[0]}`]: ok(PACKAGES[0]),
  [`GET /lineup-packages/${PACKAGE_IDS[1]}`]: ok(PACKAGES[1]),
  "GET /lineups": ok(LINEUPS),
  [`GET /lineups/${LINEUP_IDS[0]}`]: ok(LINEUPS[0]),
  [`GET /lineups/${LINEUP_IDS[2]}`]: ok(LINEUPS[2]),
};

async function openFilters(): Promise<void> {
  await fireEvent.press(await screen.findByRole("button", { name: /^Filters/ }));
}

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
});

describe("the Packages tab", () => {
  it("shows a skeleton while the packages load", async () => {
    serve({ ...API, "GET /lineup-packages": () => new Promise(() => undefined) });
    await renderApp("/packages");
    expect(await screen.findByLabelText("Loading packages")).toBeTruthy();
  });

  it("lists each package with its game, map, side and lineup count", async () => {
    serve(API);
    await renderApp("/packages");
    expect(await screen.findByRole("button", { name: A_EXEC_CARD })).toBeTruthy();
    expect(screen.getByRole("button", { name: PISTOL_CARD })).toBeTruthy();
  });

  it("leaves the map out until its name loads, and never shows an id", async () => {
    serve({ ...API, "GET /games/cs2/maps": () => new Promise(() => undefined) });
    await renderApp("/packages");
    expect(await screen.findByRole("button", { name: "Full A exec, Counter-Strike 2 · T · 2 lineups" })).toBeTruthy();
    expect(screen.queryByText(new RegExp(MIRAGE.id))).toBeNull();
  });

  it("offers All games and each lineup game but no companion game, and no Filters button until a game is picked", async () => {
    serve(API);
    await renderApp("/packages");
    expect(await screen.findByRole("checkbox", { name: "Game: All games", checked: true })).toBeTruthy();
    expect(await screen.findByRole("checkbox", { name: "Game: Counter-Strike 2" })).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: "Game: WoW Forever" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Filters/ })).toBeNull();
  });

  it("says when the games are loading or can't load, instead of hiding them", async () => {
    serve({ ...API, "GET /games": () => ({ status: 500, data: null }) });
    await renderApp("/packages");
    expect(await screen.findByText("Couldn't load games. Pull down to try again.")).toBeTruthy();
  });

  it("asks the server for the picked game, map and side, and names the game only while none is picked", async () => {
    const sent = serve({ ...API, "GET /lineup-packages": (_body, params) => ({ status: 200, data: params.side === "side_a" ? [PACKAGES[0]] : PACKAGES }) });
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Game: Counter-Strike 2" }));
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Map: Mirage" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Side: T" }));
    await screen.findByRole("checkbox", { name: "Side: T", checked: true });
    expect(await screen.findByRole("button", { name: "Full A exec, Mirage · T · 2 lineups" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: PISTOL_CARD })).toBeNull();
    const last = sent.filter((request) => request.route === "GET /lineup-packages").pop();
    expect(last?.params).toMatchObject({ game_id: CS2.id, map_id: MIRAGE.id, side: "side_a" });
  });

  it("shows the map and side that are on as chips that remove themselves", async () => {
    serve(API);
    await renderApp(`/packages?game=${CS2.id}&map=${MIRAGE.id}&side=side_a`);
    await fireEvent.press(await screen.findByRole("button", { name: "Remove filter: Mirage" }));
    expect(screen.queryByRole("button", { name: "Remove filter: Mirage" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove filter: T" })).toBeTruthy();
  });

  it("drops the map and side when another game is picked", async () => {
    const sent = serve(API);
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Game: Counter-Strike 2" }));
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Map: Mirage" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Side: T" }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: `Game: ${VALORANT.name}` }));
    await screen.findByRole("checkbox", { name: `Game: ${VALORANT.name}`, checked: true });
    const last = sent.filter((request) => request.route === "GET /lineup-packages").pop();
    expect(last?.params).toEqual({ game_id: VALORANT.id });
  });

  it("drops the game, map and side when the picked game is picked again", async () => {
    serve({ ...API, "GET /lineup-packages": (_body, params) => ({ status: 200, data: params.side === "side_a" ? [PACKAGES[0]] : PACKAGES }) });
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Game: Counter-Strike 2" }));
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Side: T" }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Game: Counter-Strike 2", checked: true }));
    await screen.findByRole("checkbox", { name: "Game: All games", checked: true });
    expect(await screen.findByRole("button", { name: PISTOL_CARD })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Filters/ })).toBeNull();
  });

  it("shows every package, with All games picked, for a link naming a game that doesn't exist", async () => {
    const sent = serve(API);
    await renderApp("/packages?game=00000000-0000-4000-8000-0000000000ff&map=00000000-0000-4000-8000-0000000000e1");
    expect(await screen.findByRole("checkbox", { name: "Game: All games", checked: true })).toBeTruthy();
    expect(await screen.findByRole("button", { name: A_EXEC_CARD })).toBeTruthy();
    expect(sent.filter((request) => request.route === "GET /lineup-packages").pop()?.params).toEqual({});
  });

  it("says when the maps can't load, rather than showing none", async () => {
    serve({ ...API, "GET /games/cs2/maps": () => ({ status: 500, data: null }) });
    await renderApp(`/packages?game=${CS2.id}`);
    await openFilters();
    expect(await screen.findByText("Couldn't load maps. Pull down to try again.")).toBeTruthy();
  });

  it("says so when no package matches, and clears the filters", async () => {
    serve({ ...API, "GET /lineup-packages": (_body, params) => ({ status: 200, data: params.game_id ? [] : PACKAGES }) });
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Game: Valorant" }));
    expect(await screen.findByText("No matching packages")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("button", { name: A_EXEC_CARD })).toBeTruthy();
  });

  it("says so when there are no packages at all", async () => {
    serve({ ...API, "GET /lineup-packages": ok([]) });
    await renderApp("/packages");
    expect(await screen.findByText("No packages yet")).toBeTruthy();
  });

  it("says when the packages can't load, and tries again on request", async () => {
    let attempts = 0;
    serve({ ...API, "GET /lineup-packages": () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: PACKAGES }) });
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: A_EXEC_CARD })).toBeTruthy();
  });
});

describe("a package", () => {
  it("opens from its row and lists its lineups, with its map in the details", async () => {
    serve(API);
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("button", { name: A_EXEC_CARD }));
    expect(await screen.findByRole("button", { name: "A Site from Ramp, Smoke, T, Jumpthrow" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mid from Spawn, Smoke, T" })).toBeTruthy();
    expect(screen.getByText("Counter-Strike 2 · Mirage · T · 2 lineups")).toBeTruthy();
  });

  it("gets its lineups from the map's list in one request, not one a lineup", async () => {
    const sent = serve(API);
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await screen.findByRole("button", { name: /^Mid from Spawn/ });
    expect(sent.filter((request) => request.route === "GET /lineups")).toHaveLength(1);
    expect(sent.some((request) => request.route.startsWith("GET /lineups/"))).toBe(false);
    expect(sent.find((request) => request.route === "GET /lineups")?.params).toEqual({ game_slug: "cs2", map_slug: "mirage" });
  });

  it("keeps the package's order, not the map list's", async () => {
    serve({ ...API, "GET /lineups": ok([LINEUPS[2], LINEUPS[0]]) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    const rows = await screen.findAllByRole("button", { name: /Smoke, T/ });
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual(["A Site from Ramp, Smoke, T, Jumpthrow", "Mid from Spawn, Smoke, T"]);
  });

  it("loads by id a lineup the map's list lacks", async () => {
    const sent = serve({ ...API, "GET /lineups": ok([LINEUPS[0]]) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByRole("button", { name: /^Mid from Spawn/ })).toBeTruthy();
    expect(sent.some((request) => request.route === `GET /lineups/${LINEUP_IDS[2]}`)).toBe(true);
    expect(sent.some((request) => request.route === `GET /lineups/${LINEUP_IDS[0]}`)).toBe(false);
  });

  it("opens a lineup on its own screen", async () => {
    serve(API);
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: /^Mid from Spawn/ }));
    expect(await screen.findByTestId("lineup-detail")).toBeTruthy();
  });

  it("shows one skeleton while the package loads", async () => {
    serve({ ...API, [`GET /lineup-packages/${PACKAGE_IDS[0]}`]: () => new Promise(() => undefined) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findAllByLabelText("Loading package")).toHaveLength(1);
  });

  it("says so when the package has no lineups", async () => {
    serve(API);
    await renderApp(`/packages/${PACKAGE_IDS[1]}`);
    expect(await screen.findByText("This package has no lineups yet.")).toBeTruthy();
  });

  it("offers a retry when the package can't load", async () => {
    let attempts = 0;
    serve({ ...API, [`GET /lineup-packages/${PACKAGE_IDS[0]}`]: () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: PACKAGES[0] }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^Mid from Spawn/ })).toBeTruthy();
  });

  it("offers a retry when the map's lineups can't load, and asks for them again", async () => {
    let attempts = 0;
    serve({ ...API, "GET /lineups": () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: LINEUPS }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^Mid from Spawn/ })).toBeTruthy();
  });

  it("offers a retry when the games can't load", async () => {
    let attempts = 0;
    const sent = serve({ ...API, "GET /games": () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: GAMES }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^Mid from Spawn/ })).toBeTruthy();
    expect(sent.some((request) => request.route.startsWith("GET /lineups/"))).toBe(false);
  });

  it("offers a retry when the game's maps can't load", async () => {
    let attempts = 0;
    serve({ ...API, "GET /games/cs2/maps": () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: MAPS }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^Mid from Spawn/ })).toBeTruthy();
  });

  it("labels a lineup that is still loading by itself", async () => {
    serve({ ...API, "GET /lineups": ok([LINEUPS[0]]), [`GET /lineups/${LINEUP_IDS[2]}`]: () => new Promise(() => undefined) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByLabelText("Loading lineup")).toBeTruthy();
    expect(screen.queryByRole("progressbar", { name: "Loading lineup" })).toBeNull();
  });

  it("asks again for a lineup that failed to load when the screen is pulled to refresh", async () => {
    let attempts = 0;
    serve({ ...API, "GET /lineups": ok([LINEUPS[0]]), [`GET /lineups/${LINEUP_IDS[2]}`]: () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: LINEUPS[2] }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await screen.findByText("Couldn't load this lineup.");
    await act(async () => {
      screen.getByTestId("package-detail").props.refreshControl.props.onRefresh();
    });
    expect(await screen.findByRole("button", { name: /^Mid from Spawn/ })).toBeTruthy();
  });

  it("says when a lineup the list lacks has been removed", async () => {
    serve({ ...API, "GET /lineups": ok([LINEUPS[0]]), [`GET /lineups/${LINEUP_IDS[2]}`]: () => ({ status: 404, data: null }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByText("This lineup is no longer available.")).toBeTruthy();
  });

  it("says so when the package is gone", async () => {
    serve({ ...API, [`GET /lineup-packages/${PACKAGE_IDS[0]}`]: () => ({ status: 404, data: null }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByText("We couldn't find that package")).toBeTruthy();
  });

  it("does not ask the server about a mangled link", async () => {
    const sent = serve(API);
    await renderApp("/packages/not-an-id");
    expect(await screen.findByText("We couldn't find that package")).toBeTruthy();
    expect(sent.some((request) => request.route.startsWith("GET /lineup-packages/"))).toBe(false);
  });
});
