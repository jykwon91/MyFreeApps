import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen } from "@testing-library/react-native";
import { store } from "../src/lib/store";
import { GAMES, LINEUP_IDS, LINEUPS, MAPS, PACKAGE_IDS, PACKAGES } from "../test-support/gameFixtures";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const ok = (data: unknown) => () => ({ status: 200, data });
const A_EXEC_CARD = "Full A exec, Counter-Strike 2 · T · 2 lineups";
const PISTOL_CARD = "Pistol round, Valorant · Any side · 0 lineups";

const API = {
  "GET /games": ok(GAMES),
  "GET /games/cs2/maps": ok(MAPS),
  "GET /lineup-packages": ok(PACKAGES),
  [`GET /lineup-packages/${PACKAGE_IDS[0]}`]: ok(PACKAGES[0]),
  [`GET /lineup-packages/${PACKAGE_IDS[1]}`]: ok(PACKAGES[1]),
  [`GET /lineups/${LINEUP_IDS[0]}`]: ok(LINEUPS[0]),
  [`GET /lineups/${LINEUP_IDS[2]}`]: ok(LINEUPS[2]),
};

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
});

describe("the Packages tab", () => {
  it("shows a skeleton while the packages load", async () => {
    serve({ ...API, "GET /lineup-packages": () => new Promise(() => undefined) });
    await renderApp("/packages");
    expect(await screen.findByLabelText("Loading packages")).toBeTruthy();
  });

  it("lists each package with its game, side and lineup count", async () => {
    serve(API);
    await renderApp("/packages");
    expect(await screen.findByRole("button", { name: A_EXEC_CARD })).toBeTruthy();
    expect(screen.getByRole("button", { name: PISTOL_CARD })).toBeTruthy();
  });

  it("offers game filters but no companion game, and no map or side until a game is picked", async () => {
    serve(API);
    await renderApp("/packages");
    expect(await screen.findByRole("checkbox", { name: "Game: Counter-Strike 2" })).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: "Game: WoW Forever" })).toBeNull();
    expect(screen.queryByRole("header", { name: "Map" })).toBeNull();
    expect(screen.queryByRole("header", { name: "Side" })).toBeNull();
  });

  it("asks the server for one game, map and side as they are picked", async () => {
    const sent = serve({ ...API, "GET /lineup-packages": (_body, params) => ({ status: 200, data: params.side === "side_a" ? [PACKAGES[0]] : PACKAGES }) });
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Game: Counter-Strike 2" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Map: Mirage" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Side: T" }));
    await screen.findByRole("checkbox", { name: "Side: T", checked: true });
    expect(await screen.findByRole("button", { name: A_EXEC_CARD })).toBeTruthy();
    expect(screen.queryByRole("button", { name: PISTOL_CARD })).toBeNull();
    const last = sent.filter((request) => request.route === "GET /lineup-packages").pop();
    expect(last?.params).toMatchObject({ game_id: "g-cs2", map_id: "m-mirage", side: "side_a" });
  });

  it("says so when no package matches, and clears the filters", async () => {
    serve({ ...API, "GET /lineup-packages": (_body, params) => ({ status: 200, data: params.game_id ? [] : PACKAGES }) });
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Game: Valorant" }));
    expect(await screen.findByText("No packages match these filters.")).toBeTruthy();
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
  it("opens from its row and lists its lineups", async () => {
    serve(API);
    await renderApp("/packages");
    await fireEvent.press(await screen.findByRole("button", { name: A_EXEC_CARD }));
    expect(await screen.findByRole("button", { name: "A Site from Ramp, Smoke, T, Jumpthrow" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mid from Spawn, Smoke, T" })).toBeTruthy();
    expect(screen.getByText("Counter-Strike 2 · T · 2 lineups")).toBeTruthy();
  });

  it("opens a lineup on its own screen", async () => {
    serve({ ...API });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: /^Mid from Spawn/ }));
    expect(await screen.findByTestId("lineup-detail")).toBeTruthy();
  });

  it("shows a skeleton while the package loads", async () => {
    serve({ ...API, [`GET /lineup-packages/${PACKAGE_IDS[0]}`]: () => new Promise(() => undefined) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByLabelText("Loading package")).toBeTruthy();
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

  it("keeps the other lineups when one fails, and retries just that one", async () => {
    let attempts = 0;
    serve({ ...API, [`GET /lineups/${LINEUP_IDS[0]}`]: () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: LINEUPS[0] }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByRole("button", { name: /^Mid from Spawn/ })).toBeTruthy();
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^A Site from Ramp/ })).toBeTruthy();
  });

  it("says when a lineup in it has been removed", async () => {
    serve({ ...API, [`GET /lineups/${LINEUP_IDS[0]}`]: () => ({ status: 404, data: null }) });
    await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByText("This lineup is no longer available.")).toBeTruthy();
  });

  it("says so when the package is gone, or the link is mangled", async () => {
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
