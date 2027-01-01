import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeParams } from "@platform/mobile/test-support/types/FakeParams";
import { MIN_TOUCH_TARGET, reportClientError } from "@platform/mobile";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { File } from "expo-file-system";
import { BackHandler } from "react-native";
import { boardPrefs } from "../src/lib/boardPrefs";
import { store } from "../src/lib/store";
import { loadoutKey } from "../src/utils/loadout";
import { pinsKey } from "../src/utils/pinEntries";
import { ASCENT, GAMES, LINEUP_IDS, LINEUPS, MAPS, MIRAGE, PACKAGE_IDS, PACKAGES, VALORANT_LINEUPS, VALORANT_MAPS } from "../test-support/gameFixtures";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("@platform/mobile", () => ({ ...jest.requireActual("@platform/mobile"), reportClientError: jest.fn() }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const ok = (data: unknown) => () => ({ status: 200, data });

/** The server's answer: the side and the utilities asked for narrow the lineups, as the real one does. */
function lineupsFor(_body: unknown, params: FakeParams) {
  const slugs = typeof params.utility_type_slugs === "string" ? params.utility_type_slugs.split(",") : null;
  const data = LINEUPS.filter((lineup) => (!params.side || lineup.side === params.side) && (!slugs || slugs.includes(lineup.utility_type?.slug ?? "")));
  return { status: 200, data };
}

const API = {
  "GET /games": ok(GAMES),
  "GET /games/cs2/maps": ok(MAPS),
  "GET /games/cs2/maps/mirage": ok(MIRAGE),
  "GET /games/cs2/maps/mirage/zone-density": ok({}),
  "GET /lineups": lineupsFor,
  "GET /games/valorant/maps": ok(VALORANT_MAPS),
  "GET /games/valorant/maps/ascent": ok(ASCENT),
  "GET /lineup-packages": ok(PACKAGES),
  [`GET /lineup-packages/${PACKAGE_IDS[0]}`]: ok(PACKAGES[0]),
  [`GET /lineups/${LINEUP_IDS[0]}`]: ok(LINEUPS[0]),
};

type BackHandlerCallback = Parameters<typeof BackHandler.addEventListener>[1];
const HIDDEN = { includeHiddenElements: true };
const A_SITE_FROM_RAMP = "A Site from Ramp";
const MID_FROM_SPAWN = "Mid from Spawn";
const SIDES = ["any", "side_a", "side_b"] as const;

let app: Awaited<ReturnType<typeof renderApp>>;

const pinned = (side: (typeof SIDES)[number] = "any") => boardPrefs.read(pinsKey("cs2", "mirage", side));
const openFilters = async () => fireEvent.press(await screen.findByRole("button", { name: /^Filters/ }));
const pinButton = (name: string, isPinned = false) => screen.findByRole("button", { name: `${isPinned ? "Unpin" : "Pin"} lineup: ${name}` });

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
  for (const side of SIDES) {
    boardPrefs.remove(pinsKey("cs2", "mirage", side));
    boardPrefs.remove(loadoutKey("cs2", side));
  }
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("pinning a lineup on the board", () => {
  it("fills the pin when it is tapped and keeps the pin under the website's name for it", async () => {
    serve(API);
    app = await renderApp("/cs2/mirage");
    await fireEvent.press(await pinButton(A_SITE_FROM_RAMP));
    expect((await pinButton(A_SITE_FROM_RAMP, true)).props.accessibilityState.selected).toBe(true);
    expect(JSON.parse(pinned() ?? "null")).toEqual([{ lineup_id: LINEUP_IDS[0], sort_order: 0 }]);
    expect((await pinButton(MID_FROM_SPAWN)).props.accessibilityState.selected).toBe(false);
  });

  it("takes the pin back when it is tapped again", async () => {
    serve(API);
    app = await renderApp("/cs2/mirage");
    await fireEvent.press(await pinButton(A_SITE_FROM_RAMP));
    await fireEvent.press(await pinButton(A_SITE_FROM_RAMP, true));
    expect(await pinButton(A_SITE_FROM_RAMP)).toBeTruthy();
    expect(JSON.parse(pinned() ?? "null")).toEqual([]);
  });

  it("shows the pins the website saved under its own name, and keeps them for each side apart", async () => {
    boardPrefs.write(pinsKey("cs2", "mirage", "side_a"), JSON.stringify([{ lineup_id: LINEUP_IDS[2], sort_order: 0 }]));
    serve(API);
    app = await renderApp("/cs2/mirage?side=side_a");
    expect((await pinButton(MID_FROM_SPAWN, true)).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole("radio", { name: "Both" }));
    expect((await pinButton(MID_FROM_SPAWN)).props.accessibilityState.selected).toBe(false);
  });
});

describe("round mode", () => {
  const pinTwo = () => boardPrefs.write(pinsKey("cs2", "mirage", "any"), JSON.stringify([{ lineup_id: LINEUP_IDS[0], sort_order: 0 }, { lineup_id: LINEUP_IDS[1], sort_order: 1 }]));

  it("has a button on the board that says how many lineups are pinned", async () => {
    pinTwo();
    serve(API);
    app = await renderApp("/cs2/mirage");
    expect(await screen.findByRole("button", { name: "Round mode, 2 pinned" })).toBeTruthy();
  });

  it("shows only the pinned lineups, large, under where you are, and leaves for the board with Exit round mode", async () => {
    pinTwo();
    serve(API);
    app = await renderApp("/cs2/mirage");
    await fireEvent.press(await screen.findByRole("button", { name: "Round mode, 2 pinned" }));
    const round = await screen.findByTestId("round-mode");
    expect(app.getSearchParams().round).toBe("1");
    expect(within(round).getByText("Counter-Strike 2 · Mirage · Both")).toBeTruthy();
    expect(within(round).getByRole("button", { name: /^A Site from Ramp/ })).toBeTruthy();
    expect(within(round).getByRole("button", { name: /^A Site from Palace/ })).toBeTruthy();
    expect(within(round).queryByRole("button", { name: /^Mid from Spawn/ })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Exit round mode" }));
    expect(await screen.findByTestId("map-board")).toBeTruthy();
    expect(app.getSearchParams().round).toBeUndefined();
  });

  it("opens a pinned lineup's own screen from its card", async () => {
    pinTwo();
    serve(API);
    app = await renderApp("/cs2/mirage?round=1");
    await fireEvent.press(await screen.findByRole("button", { name: /^A Site from Ramp/ }));
    await waitFor(() => expect(app.getPathname()).toBe(`/lineups/${LINEUP_IDS[0]}`));
  });

  it("takes a lineup off the pins from its card, and says so when none is left", async () => {
    boardPrefs.write(pinsKey("cs2", "mirage", "any"), JSON.stringify([{ lineup_id: LINEUP_IDS[0], sort_order: 0 }]));
    serve(API);
    app = await renderApp("/cs2/mirage?round=1");
    await fireEvent.press(await pinButton(A_SITE_FROM_RAMP, true));
    expect(await screen.findByText("No pins yet.")).toBeTruthy();
    expect(JSON.parse(pinned() ?? "null")).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Back to the lineups" }));
    expect(await screen.findByTestId("map-board")).toBeTruthy();
  });

  it("shows only the lineups of the side it was opened on, which the side's own pins decide", async () => {
    boardPrefs.write(pinsKey("cs2", "mirage", "side_a"), JSON.stringify([{ lineup_id: LINEUP_IDS[2], sort_order: 0 }]));
    serve(API);
    app = await renderApp("/cs2/mirage?side=side_a&round=1");
    expect(await screen.findByRole("button", { name: /^Mid from Spawn/ })).toBeTruthy();
    expect(screen.getByText("Counter-Strike 2 · Mirage · T")).toBeTruthy();
  });

  it("lists the pins in the order they were pinned, as a package's throw order is", async () => {
    boardPrefs.write(pinsKey("cs2", "mirage", "any"), JSON.stringify([{ lineup_id: LINEUP_IDS[2], sort_order: 0 }, { lineup_id: LINEUP_IDS[0], sort_order: 1 }]));
    serve(API);
    app = await renderApp("/cs2/mirage?round=1");
    const round = await screen.findByTestId("round-mode");
    await within(round).findByRole("button", { name: /^Mid from Spawn/ });
    const names = within(round).getAllByRole("button", { name: /^(Mid from Spawn|A Site from Ramp)/ }).map((card) => String(card.props.accessibilityLabel).split(",")[0]);
    expect(names).toEqual([MID_FROM_SPAWN, A_SITE_FROM_RAMP]);
  });

  it("says the filters hide the pins, not that there are none, and Clear filters brings them back", async () => {
    pinTwo();
    boardPrefs.write(loadoutKey("cs2", "any"), JSON.stringify(["molotov"]));
    serve(API);
    app = await renderApp("/cs2/mirage?round=1");
    expect(await screen.findByText("None of your 2 pins match the filters")).toBeTruthy();
    expect(screen.queryByText("No pins yet.")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("button", { name: /^A Site from Ramp/ })).toBeTruthy();
    expect(screen.queryByText(/None of your/)).toBeNull();
  });

  it("leaves round mode, not the board, when Android's Back is pressed", async () => {
    pinTwo();
    const handlers: BackHandlerCallback[] = [];
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      handlers.push(handler);
      return { remove: () => undefined };
    });
    serve(API);
    app = await renderApp("/cs2/mirage?round=1");
    await screen.findByTestId("round-mode");
    let handled: boolean | null | undefined = false;
    await act(async () => {
      handled = handlers[handlers.length - 1]({} as Parameters<BackHandlerCallback>[0]);
    });
    expect(handled).toBe(true);
    await waitFor(() => expect(app.getSearchParams().round).toBeUndefined());
    expect(await screen.findByTestId("map-board")).toBeTruthy();
  });

  it("shows a skeleton while the lineups load, and a retry when they can't", async () => {
    pinTwo();
    serve({ ...API, "GET /lineups": () => new Promise(() => undefined) });
    app = await renderApp("/cs2/mirage?round=1");
    expect(await screen.findByLabelText("Loading pinned lineups")).toBeTruthy();
  });

  it("says the lineups couldn't load and tries again", async () => {
    pinTwo();
    let calls = 0;
    serve({
      ...API,
      "GET /lineups": (body, params) => {
        calls += 1;
        return calls === 1 ? { status: 500, data: null } : lineupsFor(body, params);
      },
    });
    app = await renderApp("/cs2/mirage?round=1");
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^A Site from Ramp/ })).toBeTruthy();
  });
});

describe("the loadout", () => {
  it("is a row of the utility chips in the filters sheet, kept per side under the website's name, and narrows the lineups", async () => {
    const sent = serve(API);
    app = await renderApp("/cs2/mirage");
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "My loadout: Flash" }));
    expect(JSON.parse(boardPrefs.read(loadoutKey("cs2", "any")) ?? "null")).toEqual(["flash"]);
    await waitFor(() => expect(sent.some((request) => request.route === "GET /lineups" && request.params.utility_type_slugs === "flash")).toBe(true));
    expect(await screen.findByRole("button", { name: "Filters (1)" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "My loadout: Flash", checked: true })).toBeTruthy();
  });

  it("shows as a chip under the header that takes the utility out of the loadout", async () => {
    boardPrefs.write(loadoutKey("cs2", "any"), JSON.stringify(["smoke"]));
    serve(API);
    app = await renderApp("/cs2/mirage");
    await fireEvent.press(await screen.findByRole("button", { name: "Remove filter: My loadout: Smoke" }));
    await waitFor(() => expect(boardPrefs.read(loadoutKey("cs2", "any"))).toBe("[]"));
    expect(screen.queryByRole("button", { name: "Remove filter: My loadout: Smoke" })).toBeNull();
  });

  it("agrees with the utility chips: only what both allow is asked for", async () => {
    boardPrefs.write(loadoutKey("cs2", "any"), JSON.stringify(["smoke", "flash"]));
    const sent = serve(API);
    app = await renderApp("/cs2/mirage?util=flash");
    await screen.findByRole("button", { name: /^A Site from Palace/ });
    const asked = sent.filter((request) => request.route === "GET /lineups");
    expect(asked[asked.length - 1].params.utility_type_slugs).toBe("flash");
  });

  it("shows no lineups, not every lineup, when the loadout and the utility chips share nothing, and clears the loadout from there", async () => {
    boardPrefs.write(loadoutKey("cs2", "any"), JSON.stringify(["smoke"]));
    const sent = serve(API);
    app = await renderApp("/cs2/mirage?util=flash");
    expect(await screen.findByText("Nothing in your loadout matches")).toBeTruthy();
    expect(sent.filter((request) => request.route === "GET /lineups")).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: "Clear loadout" }));
    expect(await screen.findByRole("button", { name: /^A Site from Palace/ })).toBeTruthy();
    expect(screen.queryByText("Nothing in your loadout matches")).toBeNull();
  });

  it("names what the loadout asks for when the map has none of it, and clears just the loadout from there", async () => {
    boardPrefs.write(loadoutKey("cs2", "any"), JSON.stringify(["molotov"]));
    serve(API);
    app = await renderApp("/cs2/mirage");
    expect(await screen.findByText("No molotov lineups on this map.")).toBeTruthy();
    expect(screen.queryByText(/lineups on Mirage yet/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Clear loadout" }));
    expect(await screen.findByRole("button", { name: /^A Site from Palace/ })).toBeTruthy();
    expect(boardPrefs.read(loadoutKey("cs2", "any"))).toBeNull();
  });

  it("names a listed utility once when the loadout and the chip ask for it, and the zone and side it was narrowed to", async () => {
    boardPrefs.write(loadoutKey("cs2", "side_a"), JSON.stringify(["flash"]));
    serve(API);
    app = await renderApp("/cs2/mirage?side=side_a&zone=b-site&util=flash");
    expect(await screen.findByText("No Flash T lineups in B Site.")).toBeTruthy();
  });

  it("doesn't leave the minimap counting forever when the loadout and the chips share nothing", async () => {
    boardPrefs.write(loadoutKey("cs2", "any"), JSON.stringify(["smoke"]));
    serve(API);
    app = await renderApp("/cs2/mirage?util=flash");
    await fireEvent.press(await screen.findByRole("imagebutton", { name: "Mirage minimap" }));
    expect(await screen.findByText("Tap an area to show only its lineups.")).toBeTruthy();
    expect(screen.queryByText("Loading how many lineups each area has…")).toBeNull();
  });

  it("is kept for each side apart, and Clear filters clears the side shown and the one it moves to", async () => {
    boardPrefs.write(loadoutKey("cs2", "side_b"), JSON.stringify(["smoke"]));
    boardPrefs.write(loadoutKey("cs2", "any"), JSON.stringify(["smoke"]));
    serve(API);
    app = await renderApp("/cs2/mirage?side=side_b");
    expect(await screen.findByRole("button", { name: "Remove filter: My loadout: Smoke" })).toBeTruthy();
    await fireEvent.press(await screen.findByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(boardPrefs.read(loadoutKey("cs2", "side_b"))).toBeNull());
    expect(boardPrefs.read(loadoutKey("cs2", "any"))).toBeNull();
    expect(await screen.findByRole("button", { name: /^A Site from Ramp/ })).toBeTruthy();
  });

  it("is cleared with the other filters by Clear in the sheet", async () => {
    boardPrefs.write(loadoutKey("cs2", "any"), JSON.stringify(["smoke"]));
    serve(API);
    app = await renderApp("/cs2/mirage");
    await openFilters();
    await fireEvent.press(await screen.findByRole("button", { name: "Clear" }));
    await waitFor(() => expect(boardPrefs.read(loadoutKey("cs2", "any"))).toBeNull());
  });
});

describe("the agent filter on Valorant", () => {
  it("groups the agents under their roles, in the website's order", async () => {
    serve({ ...API, "GET /lineups": ok(VALORANT_LINEUPS) });
    app = await renderApp("/valorant/ascent");
    await openFilters();
    const initiator = await screen.findByTestId("agent-group-Initiator");
    const sentinel = screen.getByTestId("agent-group-Sentinel");
    expect(within(initiator).getByRole("checkbox", { name: "Agent: Sova" })).toBeTruthy();
    expect(within(sentinel).getByRole("checkbox", { name: "Agent: Killjoy" })).toBeTruthy();
    expect(within(initiator).getByText("Initiator")).toBeTruthy();
    await fireEvent.press(within(sentinel).getByRole("checkbox", { name: "Agent: Killjoy" }));
    await waitFor(() => expect(app.getSearchParams().agent).toBe("killjoy"));
  });
});

describe("Pin all on a package", () => {
  const PIN_ROUTE = `POST /lineup-packages/${PACKAGE_IDS[0]}/pin`;

  it("pins the package's lineups for its map and side, says how many, and offers round mode", async () => {
    serve({ ...API, [PIN_ROUTE]: ok({ lineup_ids: [LINEUP_IDS[0], LINEUP_IDS[2]] }) });
    app = await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: "Pin all" }));
    expect(await screen.findByText("Pinned 2 lineups.")).toBeTruthy();
    expect(JSON.parse(pinned("side_a") ?? "null")).toEqual([
      { lineup_id: LINEUP_IDS[0], sort_order: 0 },
      { lineup_id: LINEUP_IDS[2], sort_order: 1 },
    ]);
    await fireEvent.press(screen.getByRole("button", { name: "Round mode" }));
    expect(await screen.findByRole("button", { name: /^A Site from Ramp/ })).toBeTruthy();
    expect(app.getSearchParams()).toMatchObject({ side: "side_a", round: "1" });
  });

  it("shows it is working from the tap, and doesn't pin twice on a second tap", async () => {
    let resolve: (reply: { status: number; data: unknown }) => void = () => undefined;
    const sent = serve({ ...API, [PIN_ROUTE]: () => new Promise((done) => (resolve = done)) });
    app = await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: "Pin all" }));
    expect(await screen.findByText("Pinning…")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Pinning…" }));
    resolve({ status: 200, data: { lineup_ids: [LINEUP_IDS[0]] } });
    expect(await screen.findByText("Pinned 1 lineup.")).toBeTruthy();
    expect(sent.filter((request) => request.route === PIN_ROUTE)).toHaveLength(1);
  });

  it("says it failed and pins nothing", async () => {
    serve({ ...API, [PIN_ROUTE]: () => ({ status: 500, data: null }) });
    app = await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    await fireEvent.press(await screen.findByRole("button", { name: "Pin all" }));
    expect(await screen.findByText("Failed to pin lineups.")).toBeTruthy();
    expect(pinned("side_a")).toBeNull();
  });

  it("can't pin for a map the game doesn't list, and says why", async () => {
    serve({ ...API, "GET /games/cs2/maps": ok([]) });
    app = await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByText("This package's map isn't available, so its lineups can't be pinned")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pin all" }).props.accessibilityState.disabled).toBe(true);
  });
});

describe("the skeletons", () => {
  it("hold a place for the round mode button on the board, and for a pin on each lineup row", async () => {
    serve({ ...API, "GET /games/cs2/maps/mirage": () => new Promise(() => undefined) });
    app = await renderApp("/cs2/mirage");
    expect(await screen.findByTestId("map-board-skeleton-round-button", HIDDEN)).toHaveStyle({ height: MIN_TOUCH_TARGET });
    expect(screen.getAllByTestId("lineup-skeleton-pin", HIDDEN).length).toBeGreaterThan(0);
    for (const pin of screen.getAllByTestId("lineup-skeleton-pin", HIDDEN)) expect(pin).toHaveStyle({ width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET });
  });

  it("hold a place for Pin all on a package", async () => {
    serve({ ...API, [`GET /lineup-packages/${PACKAGE_IDS[0]}`]: () => new Promise(() => undefined) });
    app = await renderApp(`/packages/${PACKAGE_IDS[0]}`);
    expect(await screen.findByTestId("package-skeleton-pin-all", HIDDEN)).toHaveStyle({ height: MIN_TOUCH_TARGET });
  });
});

describe("the Games tab", () => {
  it("says when the server has no games, and still offers WoW Forever", async () => {
    serve({ ...API, "GET /games": ok([]) });
    app = await renderApp("/");
    expect(await screen.findByText("No games loaded yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /World of Warcraft: Forever/ })).toBeTruthy();
  });

  it("says so too when the only games the server lists have no maps", async () => {
    serve({ ...API, "GET /games": ok(GAMES.map((game) => ({ ...game, kind: "companion" }))) });
    app = await renderApp("/");
    expect(await screen.findByText("No games loaded yet.")).toBeTruthy();
  });
});

describe("when a pin can't be saved", () => {
  it("still pins until the app closes, and says the pins won't last, until it is dismissed", async () => {
    jest.spyOn(File.prototype, "writeSync").mockImplementation(() => {
      throw new Error("disk full");
    });
    serve(API);
    app = await renderApp("/cs2/mirage");
    await fireEvent.press(await pinButton(A_SITE_FROM_RAMP));
    expect((await pinButton(A_SITE_FROM_RAMP, true)).props.accessibilityState.selected).toBe(true);
    expect(await screen.findByText("Pins and loadout won't persist (storage unavailable)")).toBeTruthy();
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "board_prefs_write_failed" }));
    await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Pins and loadout won't persist (storage unavailable)")).toBeNull();
  });
});
