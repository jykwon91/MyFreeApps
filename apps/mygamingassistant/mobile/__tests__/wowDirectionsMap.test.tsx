import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { resetLoadedWalkGraphs } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import { PLAYER_SETTINGS_STORAGE_KEY, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { legFit } from "@mygamingassistant/api-client/wow/worldMap/routeFits";
import ReactNative, { AccessibilityInfo, processColor } from "react-native";
import { MAP_ANNOUNCE_DELAY_MS, MAP_MESSAGES, MAP_TEST_IDS } from "../src/constants/wowMap";
import { DIRECTIONS_MESSAGES, DIRECTIONS_STEP_PARAM, DIRECTIONS_TEST_IDS, DIRECTIONS_VIEW_PARAM } from "../src/constants/wowDirections";
import { MAP_ROUTE_COLORS } from "../src/constants/wowMapRoute";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { spyOnWalkGraph, walkFile } from "../test-support/wowWalkFiles";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
// What the map is asked to highlight, and what the strip says, on every render, in the order they happen; and every zoom to a leg.
const mockLog: string[] = [];
// While set, the map is not handed the zoom it is waiting for, so that zoom stays waiting.
const mockHold = { fit: false };
jest.mock("../src/features/wow/worldMap/MapCanvas", () => {
  const actual = jest.requireActual("../src/features/wow/worldMap/MapCanvas");
  const { createElement } = jest.requireActual("react");
  return {
    __esModule: true,
    default: (allProps: { route?: { highlight?: number | null } | null; fit?: { nonce: number; points: unknown } | null }) => {
      const props = { ...allProps, fit: mockHold.fit ? null : allProps.fit };
      if (props.fit) mockLog.push(`fit:${props.fit.nonce}:${JSON.stringify(props.fit.points)}`);
      if (props.route !== undefined) mockLog.push(`map:${props.route?.highlight ?? "none"}`);
      return createElement(actual.default, props);
    },
  };
});
jest.mock("../src/features/wow/worldMap/directions/DirectionsMapStrip", () => {
  const actual = jest.requireActual("../src/features/wow/worldMap/directions/DirectionsMapStrip");
  const { createElement } = jest.requireActual("react");
  return {
    __esModule: true,
    default: (props: { step: number | null }) => {
      mockLog.push(`strip:${props.step ?? "none"}`);
      return createElement(actual.default, props);
    },
  };
});
jest.mock("@mygamingassistant/api-client/wow/worldMap/routeFits", () => {
  const actual = jest.requireActual("@mygamingassistant/api-client/wow/worldMap/routeFits");
  return { ...actual, legFit: jest.fn(actual.legFit) };
});
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/map";
const HIDDEN = { includeHiddenElements: true };
const ELWYNN = 1429;
const D = DIRECTIONS_TEST_IDS;
const T = MAP_TEST_IDS;
const GOLDSHIRE: Partial<PlayerSettings> = { zoneId: ELWYNN, position: { x: 42, y: 65 } };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => undefined);
const announceQueued = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const walkGraph = spyOnWalkGraph();
const settle = () => act(async () => jest.advanceTimersByTimeAsync(MAP_ANNOUNCE_DELAY_MS));
const said = () => [...announce.mock.calls, ...announceQueued.mock.calls].map(([text]) => String(text));

function savePlayer(patch: Partial<PlayerSettings> = {}) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", zoneId: null, level: 10, position: null, characterSlug: null, ...patch });
}
async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByTestId(T.where, HIDDEN);
}
const openDirectionsToMaximillian = () => fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_COPY.directionsTo("Maximillian Crowe") })[0]);
/** Directions from Goldshire to Darnassus: walks, flights and a boat, so many steps. */
async function openLongRoute(destination = "Darnassus", minSteps = 4) {
  savePlayer(GOLDSHIRE);
  await open();
  await openDirectionsToMaximillian();
  await screen.findByTestId(D.steps, HIDDEN);
  await fireEvent(screen.getByTestId(D.to), "focus");
  await fireEvent.changeText(screen.getByTestId(D.to), destination);
  await fireEvent(screen.getByTestId(D.to), "submitEditing");
  await waitFor(() => expect(stepsCount()).toBeGreaterThanOrEqual(minSteps));
}
const layOutMap = (height = 500) => fireEvent(screen.getByTestId(T.canvas, HIDDEN), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height } } });
const showMap = () => fireEvent.press(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabMap }));
const showSteps = () => fireEvent.press(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabSteps }));
/** Each leg's stroke, as the colour the drawn line has (react-native-svg hands the native side a processed colour). */
const legColors = () => screen.getAllByTestId(T.routeLeg, HIDDEN).map((leg) => (leg.props.stroke as { payload: number }).payload);
const colorOf = (color: string) => processColor(color);
const stepsCount = () => screen.getAllByTestId(D.step, HIDDEN).length;

beforeEach(() => {
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  focus.mockClear();
  mockLog.length = 0;
  mockHold.fit = false;
  jest.mocked(legFit).mockClear();
  announceQueued.mockClear();
  walkGraph.mockReset();
  walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
  serve({ "GET /wow/map-captures": () => ({ status: 200, data: { captures: [] } }) });
});

describe("Directions' Steps and Map views", () => {
  it("opens on the steps, with the map one tap away and the fields left behind", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    expect(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabSteps, selected: true })).toBeTruthy();
    expect(screen.queryByTestId(T.canvas, HIDDEN)).toBeNull();
    await showMap();
    expect(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabMap, selected: true })).toBeTruthy();
    expect(screen.getByTestId(T.canvas, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(D.fields, HIDDEN)).toBeNull();
    expect(screen.queryByTestId(D.steps, HIDDEN)).toBeNull();
    await fireEvent.press(screen.getByTestId(D.summary));
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
  });

  it("draws the route: a leg per step, numbered stops, A and B", async () => {
    await openLongRoute();
    const total = stepsCount();
    await showMap();
    await layOutMap();
    expect(screen.getAllByTestId(T.routeLeg, HIDDEN)).toHaveLength(total);
    expect(screen.getAllByTestId(T.routeStop, HIDDEN)).toHaveLength(total - 1);
    expect(screen.getByTestId(T.routeStart, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(T.routeEnd, HIDDEN)).toBeTruthy();
    expect(legColors().every((color) => color === colorOf(MAP_ROUTE_COLORS.leg))).toBe(true);
  });

  it("shows a step's leg highlighted from its Show on map, and walks the route with Previous and Next", async () => {
    await openLongRoute();
    const total = stepsCount();
    expect(total).toBeGreaterThan(2);
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(2, DIRECTIONS_COPY.showOnMap) })[0]);
    await layOutMap();
    expect(screen.getByText(DIRECTIONS_MESSAGES.stepOfTotal(2, total))).toBeTruthy();
    // The highlighted leg is drawn last, over the others.
    expect(legColors().slice(0, -1).every((color) => color === colorOf(MAP_ROUTE_COLORS.leg))).toBe(true);
    expect(legColors().at(-1)).toBe(colorOf(MAP_ROUTE_COLORS.highlight));
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.next }));
    expect(screen.getByText(DIRECTIONS_MESSAGES.stepOfTotal(3, total))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.prev }));
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.prev }));
    expect(screen.getByText(DIRECTIONS_MESSAGES.stepOfTotal(1, total))).toBeTruthy();
    expect(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.prev, disabled: true })).toBeTruthy();
    expect(legColors().at(-1)).toBe(colorOf(MAP_ROUTE_COLORS.highlight));
  });

  it("brings each step's leg on screen whichever map it is on: Next moves between maps", async () => {
    await openLongRoute();
    const total = stepsCount();
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(1, DIRECTIONS_COPY.showOnMap) })[0]);
    await layOutMap();
    const mapsSeen = new Set<string>();
    for (let step = 1; step <= total; step += 1) {
      await waitFor(() => expect(screen.getByText(DIRECTIONS_MESSAGES.stepOfTotal(step, total))).toBeTruthy());
      // The leg of the step picked is on the map shown, drawn highlighted.
      await waitFor(() => expect(legColors().filter((color) => color === colorOf(MAP_ROUTE_COLORS.highlight))).toHaveLength(1));
      mapsSeen.add(String(screen.getByLabelText(/^Route from /, HIDDEN).props.accessibilityLabel));
      if (step < total) await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.next }));
    }
    expect(mapsSeen.size).toBeGreaterThan(1);
  });

  it("looks at the step again when Show on map is pressed for the step already picked", async () => {
    await openLongRoute();
    const canvasName = () => String(screen.getByLabelText(/^Route from /, HIDDEN).props.accessibilityLabel);
    const showStepOne = () => fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(1, DIRECTIONS_COPY.showOnMap) })[0]);
    await showStepOne();
    await layOutMap();
    const legMap = canvasName();
    await fireEvent.press(screen.getByTestId(D.wholeRoute));
    await waitFor(() => expect(canvasName()).not.toBe(legMap));
    await showSteps();
    await showStepOne();
    await waitFor(() => expect(canvasName()).toBe(legMap));
  });

  it("says each step once when Next is pressed, and nothing when the map opens", async () => {
    await openLongRoute();
    await settle();
    announce.mockClear();
    announceQueued.mockClear();
    await showMap();
    await settle();
    expect(said()).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.next }));
    await settle();
    expect(said().filter((text) => text.startsWith("Step 1 of "))).toHaveLength(1);
  });

  it("opens on the view and step the address holds", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?npc=448&${DIRECTIONS_VIEW_PARAM}=map&${DIRECTIONS_STEP_PARAM}=1`);
    await fireEvent.press(within(screen.getByTestId(T.card, HIDDEN)).getByRole("button", { name: /^Directions to / }));
    expect(await screen.findByRole("tab", { name: DIRECTIONS_MESSAGES.tabMap, selected: true })).toBeTruthy();
    await waitFor(() => expect(screen.getByText(DIRECTIONS_MESSAGES.stepOfTotal(1, 1))).toBeTruthy());
  });

  it("forgets the view and the step when directions close", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?npc=448`);
    const directionsTo = () => within(screen.getByTestId(T.card, HIDDEN)).getByRole("button", { name: /^Directions to / });
    await fireEvent.press(directionsTo());
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(1, DIRECTIONS_COPY.showOnMap) })[0]);
    expect(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabMap, selected: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    await fireEvent.press(directionsTo());
    expect(await screen.findByRole("tab", { name: DIRECTIONS_MESSAGES.tabSteps, selected: true })).toBeTruthy();
    await showMap();
    expect(screen.getByText(DIRECTIONS_MESSAGES.stepCount(1))).toBeTruthy();
  });

  it("lets go of the picked step when the route changes", async () => {
    await openLongRoute();
    const total = stepsCount();
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(2, DIRECTIONS_COPY.showOnMap) })[0]);
    await showSteps();
    await fireEvent.press(screen.getByTestId(D.swap));
    await screen.findByTestId(D.steps, HIDDEN);
    await showMap();
    await layOutMap();
    expect(screen.queryByText(DIRECTIONS_MESSAGES.stepOfTotal(2, total))).toBeNull();
    expect(legColors().filter((color) => color === colorOf(MAP_ROUTE_COLORS.highlight))).toHaveLength(0);
  });
});

describe("Directions' Map view keeps the step and the route together", () => {
  const showStepTwo = () => fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(2, DIRECTIONS_COPY.showOnMap) })[0]);
  /** Every strip render comes right after the map's (the map is above it) in the same commit, and they agree on the step. A strip that changed with no map render before it fails. */
  const expectStripAndMapAgree = (log: readonly string[]) => {
    const renders = log.filter((entry) => !entry.startsWith("fit:"));
    renders.forEach((entry, i) => {
      if (!entry.startsWith("strip:")) return;
      const before = renders[i - 1];
      if (before?.startsWith("map:")) return expect(before.replace("map:", "")).toBe(entry.replace("strip:", ""));
      const earlierStrip = renders.slice(0, i).reverse().find((earlier) => earlier.startsWith("strip:"));
      expect(entry).toBe(earlierStrip);
    });
  };

  it("never shows or zooms to the old step on a new route (Retry in the Map view)", async () => {
    resetLoadedWalkGraphs();
    walkGraph.mockRejectedValue(new Error("offline"));
    await openLongRoute();
    const total = stepsCount();
    await showStepTwo();
    await layOutMap();
    expect(await screen.findByText(DIRECTIONS_COPY.walkLoadFailed)).toBeTruthy();
    expect(screen.getByText(DIRECTIONS_MESSAGES.stepOfTotal(2, total))).toBeTruthy();
    // (The spy is live: Show on map zoomed to step 2's leg.)
    expect(legFit).toHaveBeenCalledWith(expect.anything(), expect.anything(), 2, expect.any(Number));
    const oldStepLine = String(within(screen.getByTestId(D.strip)).getByLabelText(/^Step 2 of/).props.accessibilityLabel);
    walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
    jest.mocked(legFit).mockClear();
    mockLog.length = 0;
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.retry }));
    await waitFor(() => expect(screen.queryByText(DIRECTIONS_COPY.walkLoadFailed)).toBeNull());
    // The route really changed (its walking steps are along the ground now), and the old step is gone with it.
    await waitFor(() => expect(within(screen.getByTestId(D.strip)).queryByLabelText(oldStepLine)).toBeNull());
    expect(screen.getByText(DIRECTIONS_MESSAGES.stepCount(total))).toBeTruthy();
    // On no render was a step picked for the old route shown, highlighted or zoomed to.
    expect(mockLog.filter((entry) => entry.startsWith("strip:") || entry.startsWith("map:")).filter((entry) => !entry.endsWith(":none"))).toEqual([]);
    expect(legFit).not.toHaveBeenCalled();
    // The new route is looked at once, as a whole.
    expect(new Set(mockLog.filter((entry) => entry.startsWith("fit:")).map((entry) => entry.split(":")[1])).size).toBe(1);
  });

  it("changes the strip's step and the highlighted leg in the same commit on Next and Previous", async () => {
    await openLongRoute();
    await showStepTwo();
    await layOutMap();
    mockLog.length = 0;
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.next }));
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.prev }));
    expect(mockLog).toContain("strip:3");
    expect(mockLog).toContain("map:3");
    expectStripAndMapAgree(mockLog);
  });

  it("takes two quick presses of Next to the second step on, not twice to the same one", async () => {
    await openLongRoute();
    const total = stepsCount();
    await showStepTwo();
    await layOutMap();
    const next = screen.getByRole("button", { name: DIRECTIONS_MESSAGES.next });
    await act(async () => {
      next.props.onClick();
      await Promise.resolve();
      next.props.onClick();
    });
    expect(screen.getByText(DIRECTIONS_MESSAGES.stepOfTotal(4, total))).toBeTruthy();
  });

  it("follows an address that moves to a step the presses never went through, instead of holding the step they reached", async () => {
    await openLongRoute("Darnassus", 6);
    const total = stepsCount();
    await showStepTwo();
    await layOutMap();
    await act(async () => {
      screen.getByRole("button", { name: DIRECTIONS_MESSAGES.next }).props.onClick();
      router.setParams({ [DIRECTIONS_STEP_PARAM]: "5" });
    });
    expect(await screen.findByText(DIRECTIONS_MESSAGES.stepOfTotal(5, total))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.next }));
    expect(screen.getByText(DIRECTIONS_MESSAGES.stepOfTotal(6, total))).toBeTruthy();
  });

  it.each(["0", "-1", "abc", "1.5", "99", "1e400"])("treats %s as no step picked: the step count shows and no leg is highlighted", async (bad) => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?npc=448&${DIRECTIONS_VIEW_PARAM}=map&${DIRECTIONS_STEP_PARAM}=${bad}`);
    await fireEvent.press(within(screen.getByTestId(T.card, HIDDEN)).getByRole("button", { name: /^Directions to / }));
    expect(await screen.findByText(DIRECTIONS_MESSAGES.stepCount(1))).toBeTruthy();
    await layOutMap();
    expect(legColors().filter((color) => color === colorOf(MAP_ROUTE_COLORS.highlight))).toHaveLength(0);
    expect(legFit).not.toHaveBeenCalled();
  });

  it("zooms to the leg of a step the address holds", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?npc=448&${DIRECTIONS_VIEW_PARAM}=map&${DIRECTIONS_STEP_PARAM}=1`);
    await fireEvent.press(within(screen.getByTestId(T.card, HIDDEN)).getByRole("button", { name: /^Directions to / }));
    await waitFor(() => expect(legFit).toHaveBeenCalledWith(expect.anything(), expect.anything(), 1, expect.any(Number)));
  });

  it("has no Previous or Next for a route of one step", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await showMap();
    expect(await screen.findByText(DIRECTIONS_MESSAGES.stepCount(1))).toBeTruthy();
    expect(screen.queryByTestId(D.prev)).toBeNull();
    expect(screen.queryByTestId(D.next)).toBeNull();
  });

  it("says there is no route, without a Whole route, when none connects the ends", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent(screen.getByTestId(D.to), "focus");
    await fireEvent.changeText(screen.getByTestId(D.to), "Zephras Isle");
    await fireEvent(screen.getByTestId(D.to), "submitEditing");
    await showMap();
    expect(await screen.findByText(DIRECTIONS_COPY.noRoute("Your location", "Zephras Isle", "Alliance"))).toBeTruthy();
    expect(screen.queryByTestId(D.wholeRoute)).toBeNull();
    expect(screen.queryByTestId(D.next)).toBeNull();
  });

  const toZephrasIsle = async () => {
    await fireEvent(screen.getByTestId(D.to), "focus");
    await fireEvent.changeText(screen.getByTestId(D.to), "Zephras Isle");
    await fireEvent(screen.getByTestId(D.to), "submitEditing");
  };
  const noRouteCopy = () => DIRECTIONS_COPY.noRoute("Your location", "Zephras Isle", "Alliance");

  it("shows the no-route copy, without throwing, when a link brings a step to a route that has none", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await toZephrasIsle();
    await showMap();
    expect(await screen.findByText(noRouteCopy())).toBeTruthy();
    await act(async () => router.setParams({ [DIRECTIONS_STEP_PARAM]: "2" }));
    expect(await screen.findByText(noRouteCopy())).toBeTruthy();
    expect(screen.queryByTestId(D.next)).toBeNull();
  });

  it("shows the no-route copy, without throwing, when a link brings a step after the last one was let go with its route", async () => {
    await openLongRoute();
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(2, DIRECTIONS_COPY.showOnMap) })[0]);
    await showSteps();
    await toZephrasIsle();
    await showMap();
    expect(await screen.findByText(noRouteCopy())).toBeTruthy();
    await act(async () => router.setParams({ [DIRECTIONS_STEP_PARAM]: "2" }));
    expect(await screen.findByText(noRouteCopy())).toBeTruthy();
  });

  it("still says the walking routes didn't load, with a Retry, under the map when no route connects the ends", async () => {
    resetLoadedWalkGraphs();
    walkGraph.mockRejectedValue(new Error("offline"));
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await toZephrasIsle();
    await showMap();
    expect(await screen.findByText(noRouteCopy())).toBeTruthy();
    expect(within(screen.getByTestId(D.strip)).getByText(DIRECTIONS_COPY.walkLoadFailed)).toBeTruthy();
    walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.retry }));
    await waitFor(() => expect(screen.queryByText(DIRECTIONS_COPY.walkLoadFailed)).toBeNull());
    expect(screen.getByText(noRouteCopy())).toBeTruthy();
  });

  it("offers Whole route only once there is a route, not while it is being found", async () => {
    resetLoadedWalkGraphs();
    savePlayer(GOLDSHIRE);
    let load: (file: ArrayBuffer) => void = () => undefined;
    walkGraph.mockReturnValueOnce(new Promise<ArrayBuffer>((resolve) => (load = resolve)));
    await open();
    await openDirectionsToMaximillian();
    await showMap();
    expect(screen.getByTestId(D.stripPlanning, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(D.wholeRoute)).toBeNull();
    await act(async () => load(walkFile(0)));
    expect(await screen.findByTestId(D.wholeRoute)).toBeTruthy();
  });

  it("goes up a map on the Directions map without changing the tab Directions was opened from", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.press(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }));
    await openDirectionsToMaximillian();
    await showMap();
    await layOutMap();
    await fireEvent(screen.getByLabelText(/^Route from /, HIDDEN), "accessibilityAction", { nativeEvent: { actionName: "up" } });
    await waitFor(() => expect(screen.getByLabelText(/^Route from .*Eastern Kingdoms$/, HIDDEN)).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it("fits the picked leg again when the map changes size under a view nobody has moved, and leaves one that was", async () => {
    await openLongRoute();
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(2, DIRECTIONS_COPY.showOnMap) })[0]);
    await layOutMap();
    const fits = () => new Set(mockLog.filter((entry) => entry.startsWith("fit:")).map((entry) => entry.split(":")[1])).size;
    const before = fits();
    await act(async () => jest.advanceTimersByTimeAsync(5));
    await layOutMap(400);
    expect(fits()).toBe(before + 1);
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.zoomIn }));
    await act(async () => jest.advanceTimersByTimeAsync(5));
    await layOutMap(300);
    expect(fits()).toBe(before + 1);
  });

  it("ends on the newest zoom when the map changes size while a newer zoom on the same map is waiting", async () => {
    // Goldshire to Ironforge: its second leg and the whole route are both on the Eastern Kingdoms map.
    await openLongRoute("Ironforge", 3);
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(2, DIRECTIONS_COPY.showOnMap) })[0]);
    await layOutMap();
    const legFitted = jest.mocked(legFit).mock.results.filter((result) => result.value).at(-1)?.value;
    expect(legFitted).toBeDefined();
    const legPoints = JSON.stringify(legFitted.points);
    await act(async () => jest.advanceTimersByTimeAsync(5));
    mockHold.fit = true;
    await fireEvent.press(screen.getByTestId(D.wholeRoute));
    await act(async () => jest.advanceTimersByTimeAsync(5));
    await layOutMap(400);
    mockLog.length = 0;
    mockHold.fit = false;
    await layOutMap(500);
    const zooms = mockLog.filter((entry) => entry.startsWith("fit:"));
    expect(zooms.length).toBeGreaterThan(0);
    // What the map ends on is the whole route that was asked for last, not the leg shown again for the new size.
    expect(zooms.at(-1)).not.toContain(legPoints);
  });

  it("keeps a step a link brings to a route that had none, as it does after an earlier step", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?npc=448`);
    await fireEvent.press(within(screen.getByTestId(T.card, HIDDEN)).getByRole("button", { name: /^Directions to / }));
    await showMap();
    expect(await screen.findByText(DIRECTIONS_MESSAGES.stepCount(1))).toBeTruthy();
    await act(async () => router.setParams({ [DIRECTIONS_STEP_PARAM]: "1" }));
    expect(await screen.findByText(DIRECTIONS_MESSAGES.stepOfTotal(1, 1))).toBeTruthy();
  });

  it("keeps a step a link brings after an earlier step was let go with its route", async () => {
    await openLongRoute();
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(2, DIRECTIONS_COPY.showOnMap) })[0]);
    await showSteps();
    await fireEvent.press(screen.getByTestId(D.swap));
    await screen.findByTestId(D.steps, HIDDEN);
    await showMap();
    expect(screen.queryByText(/^Step 2 of \d+$/)).toBeNull();
    await act(async () => router.setParams({ [DIRECTIONS_STEP_PARAM]: "1" }));
    expect(await screen.findByText(/^Step 1 of \d+$/)).toBeTruthy();
  });

  it("names the map without a start as a route to where it goes", async () => {
    savePlayer();
    await open(`${PAGE}?npc=448`);
    await fireEvent.press(within(screen.getByTestId(T.card, HIDDEN)).getByRole("button", { name: /^Directions to / }));
    await showMap();
    expect(screen.getByLabelText(DIRECTIONS_MESSAGES.mapLabel(null, "Hogger", "Elwynn Forest"), HIDDEN)).toBeTruthy();
  });
});

describe("Directions' screen reader focus", () => {
  const focused: { props: Record<string, unknown> }[] = [];
  beforeEach(() => {
    focused.length = 0;
    // The test renderer has no native views to hand out a handle for: the node asked about is kept to say which one it was.
    jest.spyOn(ReactNative, "findNodeHandle").mockImplementation((node) => focused.push(node as { props: Record<string, unknown> }));
  });
  afterEach(() => jest.mocked(ReactNative.findNodeHandle).mockRestore());

  it("takes a screen reader to the step's line when a step is shown from the steps, and back to the top from the summary", async () => {
    await openLongRoute();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    focus.mockClear();
    focused.length = 0;
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(2, DIRECTIONS_COPY.showOnMap) })[0]);
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(focus).toHaveBeenCalledTimes(1);
    expect(String(focused[0]?.props.accessibilityLabel)).toMatch(/^Step 2 of \d+: /);
    focus.mockClear();
    focused.length = 0;
    await fireEvent.press(screen.getByTestId(D.summary));
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focused[0]?.props.accessibilityRole).toBe("header");
    expect(screen.getByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    focus.mockClear();
    await showMap();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(focus).not.toHaveBeenCalled();
  });
});

describe("Directions' Map view while the route isn't there", () => {
  it("says it is finding the route while the walking routes load, and shows the route when they are in", async () => {
    resetLoadedWalkGraphs();
    savePlayer(GOLDSHIRE);
    let load: (file: ArrayBuffer) => void = () => undefined;
    walkGraph.mockReturnValueOnce(new Promise<ArrayBuffer>((resolve) => (load = resolve)));
    await open();
    await openDirectionsToMaximillian();
    await showMap();
    expect(screen.getByTestId(D.stripPlanning, HIDDEN)).toBeTruthy();
    expect(screen.getByLabelText(DIRECTIONS_MESSAGES.planning, HIDDEN)).toBeTruthy();
    expect(screen.queryByText(DIRECTIONS_MESSAGES.stepCount(1))).toBeNull();
    await act(async () => load(walkFile(0)));
    await layOutMap();
    expect(await screen.findByText(DIRECTIONS_MESSAGES.stepCount(1))).toBeTruthy();
    expect(screen.getAllByTestId(T.routeLeg, HIDDEN)).toHaveLength(1);
    expect(screen.queryByTestId(D.stripPlanning, HIDDEN)).toBeNull();
  });

  it("says when the walking routes failed, with a Retry that brings the route", async () => {
    resetLoadedWalkGraphs();
    savePlayer(GOLDSHIRE);
    walkGraph.mockRejectedValueOnce(new Error("offline"));
    await open();
    await openDirectionsToMaximillian();
    await showMap();
    expect(await screen.findByText(DIRECTIONS_COPY.walkLoadFailed)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.retry }));
    await waitForRetry();
    expect(screen.queryByText(DIRECTIONS_COPY.walkLoadFailed)).toBeNull();
    expect(walkGraph).toHaveBeenCalledTimes(2);
  });

  it("asks for a start when there isn't one", async () => {
    savePlayer();
    await open(`${PAGE}?npc=448`);
    await fireEvent.press(within(screen.getByTestId(T.card, HIDDEN)).getByRole("button", { name: /^Directions to / }));
    await showMap();
    expect(screen.getByText(DIRECTIONS_COPY.needStart)).toBeTruthy();
    expect(screen.queryByRole("button", { name: DIRECTIONS_MESSAGES.next })).toBeNull();
    expect(screen.queryByTestId(T.routeLeg, HIDDEN)).toBeNull();
  });
});

async function waitForRetry() {
  await screen.findByText(DIRECTIONS_MESSAGES.stepCount(1));
}
