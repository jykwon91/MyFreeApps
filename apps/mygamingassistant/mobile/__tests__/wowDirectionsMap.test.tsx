import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { resetLoadedWalkGraphs } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import { PLAYER_SETTINGS_STORAGE_KEY, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { AccessibilityInfo, processColor } from "react-native";
import { MAP_ANNOUNCE_DELAY_MS, MAP_TEST_IDS } from "../src/constants/wowMap";
import { DIRECTIONS_MESSAGES, DIRECTIONS_STEP_PARAM, DIRECTIONS_TEST_IDS, DIRECTIONS_VIEW_PARAM } from "../src/constants/wowDirections";
import { MAP_ROUTE_COLORS } from "../src/constants/wowMapRoute";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { spyOnWalkGraph, walkFile } from "../test-support/wowWalkFiles";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/map";
const HIDDEN = { includeHiddenElements: true };
const ELWYNN = 1429;
const D = DIRECTIONS_TEST_IDS;
const T = MAP_TEST_IDS;
const GOLDSHIRE: Partial<PlayerSettings> = { zoneId: ELWYNN, position: { x: 42, y: 65 } };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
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
async function openLongRoute() {
  savePlayer(GOLDSHIRE);
  await open();
  await openDirectionsToMaximillian();
  await screen.findByTestId(D.steps, HIDDEN);
  await fireEvent(screen.getByTestId(D.to), "focus");
  await fireEvent.changeText(screen.getByTestId(D.to), "Darnassus");
  await fireEvent(screen.getByTestId(D.to), "submitEditing");
  await waitFor(() => expect(stepsCount()).toBeGreaterThan(3));
}
const layOutMap = () => fireEvent(screen.getByTestId(T.canvas, HIDDEN), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 500 } } });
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
