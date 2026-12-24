import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { resetLoadedWalkGraphs } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import { PLAYER_SETTINGS_STORAGE_KEY, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION, MAP_KIND, type WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { zoneToWorld } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { loadWorldMap } from "@mygamingassistant/api-client/wow/worldMap/loadWorldMap";
import { worldToMap } from "@mygamingassistant/api-client/wow/worldMap/mapGeometry";
import { buildPlaces } from "@mygamingassistant/api-client/wow/worldMap/places";
import { ENDPOINT_KIND, resolveEndpoint } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { KEYBOARD_FIELD_CLEARANCE } from "@platform/mobile";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { getByGestureTestId, fireGestureHandler } from "react-native-gesture-handler/jest-utils";
import { router } from "expo-router";
import ReactNative, { AccessibilityInfo, Keyboard } from "react-native";
import { DIRECTIONS_PICK_BANNER, DIRECTIONS_MESSAGES, DIRECTIONS_TAP_PROMPTS, DIRECTIONS_TEST_IDS } from "../src/constants/wowDirections";
import { MAP_ANNOUNCE_DELAY_MS, MAP_CANVAS, MAP_GESTURE_IDS, MAP_MESSAGES, MAP_TEST_IDS } from "../src/constants/wowMap";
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
const startsWith = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
const CHOOSE_ON_MAP = startsWith(DIRECTIONS_COPY.chooseOnMap);
const YOUR_LOCATION = startsWith(DIRECTIONS_COPY.yourLocation);
const dismissKeyboard = jest.spyOn(Keyboard, "dismiss");
jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => undefined);
const walkGraph = spyOnWalkGraph();
const settle = () => act(async () => jest.advanceTimersByTimeAsync(MAP_ANNOUNCE_DELAY_MS));
let data: WorldMapData;

function savePlayer(patch: Partial<PlayerSettings> = {}) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", zoneId: null, level: 10, position: null, characterSlug: null, ...patch });
}
async function open() {
  await renderApp(PAGE);
  await screen.findByTestId(T.where, HIDDEN);
}
const openDirectionsToMaximillian = () => fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_COPY.directionsTo("Maximillian Crowe") })[0]);
const layOutMap = () => fireEvent(screen.getByTestId(T.canvas, HIDDEN), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 500 } } });
/** The canvas point of a spot (zone percent) on the zone map at the whole-map zoom: the 3:2 picture fills the width, centred down it. */
const onScreen = (x: number, y: number) => ({ x: (x / 100) * 375, y: (500 - (375 * 2) / 3) / 2 + (y / 100) * ((375 * 2) / 3) });
const tapMap = (at: { x: number; y: number }) =>
  act(async () => fireGestureHandler(getByGestureTestId(MAP_GESTURE_IDS.tap), [{ x: at.x - MAP_CANVAS.backSwipeEdge, y: at.y }, { x: at.x - MAP_CANVAS.backSwipeEdge, y: at.y }]));
/** A spot on Elwynn Forest's own map (zone percent) that is not Goldshire, with the title the app gives it. */
const SPOT = { x: 60, y: 60 };
function titleOf(x: number, y: number): string {
  const end = resolveEndpoint({ kind: ENDPOINT_KIND.point, zoneId: ELWYNN, x, y }, data, buildPlaces(data), FACTION.alliance);
  if (!end) throw new Error("no end");
  return end.title;
}
/** Directions open on the Map view, a box focused: the shortcut row is listed. */
async function openMapWithBoxFocused(box: string) {
  savePlayer(GOLDSHIRE);
  await open();
  await openDirectionsToMaximillian();
  await screen.findByTestId(D.steps, HIDDEN);
  await fireEvent(screen.getByTestId(box), "focus");
}
async function chooseOnMapFor(box: string) {
  await openMapWithBoxFocused(box);
  await fireEvent.press(await screen.findByRole("button", { name: CHOOSE_ON_MAP }));
  await layOutMap();
  // Zoomed out to the whole map, so the taps land where `onScreen` says.
  const fit = screen.getByRole("button", { name: MAP_MESSAGES.fitLabel });
  if (!fit.props.accessibilityState?.disabled) await fireEvent.press(fit);
}
const bannerText = () => screen.getByTestId(D.pickBanner, HIDDEN);

beforeAll(async () => {
  data = await loadWorldMap();
});

beforeEach(() => {
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  dismissKeyboard.mockClear();
  walkGraph.mockReset();
  walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
  serve({ "GET /wow/map-captures": () => ({ status: 200, data: { captures: [] } }) });
});

describe("Choose on map", () => {
  it("is a row under each box, saying what a tap does for that end", async () => {
    await openMapWithBoxFocused(D.from);
    expect(await screen.findByRole("button", { name: `${DIRECTIONS_COPY.chooseOnMap}, ${DIRECTIONS_TAP_PROMPTS.start}` })).toBeTruthy();
    expect(screen.getByRole("button", { name: YOUR_LOCATION })).toBeTruthy();
    await fireEvent(screen.getByTestId(D.from), "blur");
    await fireEvent(screen.getByTestId(D.to), "focus");
    expect(await screen.findByRole("button", { name: `${DIRECTIONS_COPY.chooseOnMap}, ${DIRECTIONS_TAP_PROMPTS.destination}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: YOUR_LOCATION })).toBeNull();
  });

  it("lists the rows in a scroll view that pads for the keyboard, so the last row is not left under it", async () => {
    await openMapWithBoxFocused(D.from);
    const list = await screen.findByTestId(T.searchResults, HIDDEN);
    expect(list.props.bottomOffset).toBe(KEYBOARD_FIELD_CLEARANCE);
    expect(list.props.automaticallyAdjustKeyboardInsets).toBeUndefined();
  });

  it("puts the keyboard and the typed words away, shows the map with the banner and Cancel, and takes the tabs and the steps off the screen", async () => {
    await openMapWithBoxFocused(D.from);
    await fireEvent.changeText(screen.getByTestId(D.from), "Stormwind");
    await fireEvent.press((await screen.findAllByRole("button", { name: CHOOSE_ON_MAP }))[0]);
    expect(dismissKeyboard).toHaveBeenCalled();
    expect(screen.getByTestId(T.canvas, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(D.fields, HIDDEN)).toBeNull();
    expect(screen.queryByTestId(D.tabs, HIDDEN)).toBeNull();
    expect(screen.queryByTestId(D.strip, HIDDEN)).toBeNull();
    expect(screen.getByText(DIRECTIONS_PICK_BANNER.zone.start)).toBeTruthy();
    expect(screen.getByRole("button", { name: DIRECTIONS_PICK_BANNER.cancel })).toBeTruthy();
    // The words typed were let go of, not kept for later.
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_PICK_BANNER.cancel }));
    await fireEvent.press(screen.getByTestId(D.summary));
    expect(await screen.findByTestId(D.fields, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
  });

  it("sets the start from a tap on a zone's map, and the route is worked out for it", async () => {
    await chooseOnMapFor(D.from);
    await tapMap(onScreen(SPOT.x, SPOT.y));
    expect(screen.queryByTestId(D.pickBanner, HIDDEN)).toBeNull();
    expect(await screen.findByTestId(D.strip, HIDDEN)).toBeTruthy();
    expect(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.routeEnds(titleOf(SPOT.x, SPOT.y), "Maximillian Crowe") })).toBeTruthy();
    // The picked spot is shown in its box, with its zone and coordinates.
    await fireEvent.press(screen.getByTestId(D.summary));
    expect(await screen.findByText(/^Elwynn Forest · 60\.0, 60\.0$/)).toBeTruthy();
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
  });

  it("sets the destination from a tap on a spot the route already starts from", async () => {
    await chooseOnMapFor(D.to);
    expect(screen.getByText(DIRECTIONS_PICK_BANNER.zone.destination)).toBeTruthy();
    await tapMap(onScreen(GOLDSHIRE.position?.x ?? 0, GOLDSHIRE.position?.y ?? 0));
    expect(screen.queryByTestId(D.pickBanner, HIDDEN)).toBeNull();
    expect(screen.getByRole("button", { name: DIRECTIONS_MESSAGES.routeEnds(DIRECTIONS_COPY.yourLocation, titleOf(42, 65)) })).toBeTruthy();
  });

  it("says to open a zone first on a continent, sets nothing from a tap there, and a zone's map takes the next tap", async () => {
    await chooseOnMapFor(D.from);
    await fireEvent(screen.getByLabelText(/^Route to |^Route from /, HIDDEN), "accessibilityAction", { nativeEvent: { actionName: "up" } });
    expect(await screen.findByText(DIRECTIONS_PICK_BANNER.wide.start)).toBeTruthy();
    const continent = [...data.maps.values()].find((map) => map.kind === MAP_KIND.continent && map.name === "Eastern Kingdoms");
    const elwynn = data.zoneById.get(ELWYNN);
    const at = continent && elwynn ? worldToMap(continent, zoneToWorld(elwynn, 60, 40)) : null;
    if (!at) throw new Error("no spot");
    await tapMap({ x: (at.x / 100) * 375, y: (500 - 250) / 2 + (at.y / 100) * 250 });
    // The zone under the tap opened (as anywhere on this map); nothing was set, and the choosing goes on.
    expect(await screen.findByText(DIRECTIONS_PICK_BANNER.zone.start)).toBeTruthy();
    expect(screen.getByTestId(D.pickBanner, HIDDEN)).toBeTruthy();
  });

  it("is left by Cancel, with the trip as it was", async () => {
    await chooseOnMapFor(D.from);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_PICK_BANNER.cancel }));
    expect(screen.queryByTestId(D.pickBanner, HIDDEN)).toBeNull();
    expect(await screen.findByTestId(D.strip, HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(D.summary));
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
  });

  it("is left first by Back; Close while choosing leaves the directions at once, and they reopen with no choosing", async () => {
    await chooseOnMapFor(D.from);
    await act(async () => router.back());
    expect(screen.queryByTestId(D.pickBanner, HIDDEN)).toBeNull();
    expect(screen.getByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    await fireEvent.press(screen.getByTestId(D.summary));
    await fireEvent(screen.getByTestId(D.to), "focus");
    await fireEvent.press(await screen.findByRole("button", { name: CHOOSE_ON_MAP }));
    expect(screen.getByTestId(D.pickBanner, HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }));
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    expect(screen.getByTestId(D.tabs, HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabMap }));
    expect(screen.queryByTestId(D.pickBanner, HIDDEN)).toBeNull();
  });

  it("ends when another view is shown without the planner (a link), leaving the tabs and no choosing behind", async () => {
    await chooseOnMapFor(D.from);
    await act(async () => router.setParams({ dv: "steps" }));
    expect(await screen.findByTestId(D.tabs, HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabMap }));
    expect(screen.queryByTestId(D.pickBanner, HIDDEN)).toBeNull();
  });

  it("is forgotten when the directions go away without the planner (a link) and come back", async () => {
    await chooseOnMapFor(D.from);
    await act(async () => router.setParams({ dir: "0" }));
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
    await act(async () => router.setParams({ dir: "1" }));
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    expect(screen.queryByTestId(D.pickBanner, HIDDEN)).toBeNull();
  });

  it("is not offered to a screen reader, whose map is one element a tap cannot choose on; typing a place still is", async () => {
    const reader = jest.mocked(AccessibilityInfo.isScreenReaderEnabled);
    const original = reader.getMockImplementation();
    reader.mockResolvedValue(true);
    try {
      await openMapWithBoxFocused(D.to);
      await act(async () => undefined);
      await fireEvent.changeText(screen.getByTestId(D.to), "Stormwind");
      expect((await screen.findAllByRole("button", { name: startsWith("Stormwind City") })).length).toBeGreaterThan(0);
      expect(screen.queryByRole("button", { name: CHOOSE_ON_MAP })).toBeNull();
      await fireEvent.changeText(screen.getByTestId(D.to), "");
      expect(screen.queryByRole("button", { name: CHOOSE_ON_MAP })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
      await fireEvent(screen.getByTestId(D.from), "focus");
      expect(await screen.findByRole("button", { name: YOUR_LOCATION })).toBeTruthy();
      expect(screen.queryByRole("button", { name: CHOOSE_ON_MAP })).toBeNull();
    } finally {
      // (React Native's setup makes this a plain mock, so putting its own answer back is what restores it.)
      if (original) reader.mockImplementation(original);
    }
  });

  it("is not offered either until the screen reader's setting has been read, and is once it is known to be off", async () => {
    const reader = jest.mocked(AccessibilityInfo.isScreenReaderEnabled);
    const original = reader.getMockImplementation();
    let answer: (isOn: boolean) => void = () => undefined;
    reader.mockReturnValue(new Promise<boolean>((resolve) => (answer = resolve)));
    try {
      await openMapWithBoxFocused(D.to);
      expect(screen.queryByTestId(T.searchResults, HIDDEN)).toBeNull();
      expect(screen.queryByRole("button", { name: CHOOSE_ON_MAP })).toBeNull();
      await act(async () => answer(false));
      expect(await screen.findByRole("button", { name: CHOOSE_ON_MAP })).toBeTruthy();
    } finally {
      if (original) reader.mockImplementation(original);
    }
  });

  it("keeps the map the player opened while choosing when the walking routes arrive late, and after Cancel", async () => {
    resetLoadedWalkGraphs();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    walkGraph.mockImplementation(async (mapId) => {
      await gate;
      return walkFile(mapId);
    });
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await fireEvent(await screen.findByTestId(D.to, HIDDEN), "focus");
    await fireEvent.changeText(screen.getByTestId(D.to), "Darnassus");
    await fireEvent(screen.getByTestId(D.to), "submitEditing");
    await fireEvent(screen.getByTestId(D.from), "focus");
    await fireEvent.press(await screen.findByRole("button", { name: CHOOSE_ON_MAP }));
    await layOutMap();
    const mapName = () => String(screen.getByLabelText(/^Route /, HIDDEN).props.accessibilityLabel).split(". ").pop() ?? "";
    // To a place on another continent: the map to choose on is the whole-world one. The player opens a continent, then a zone on it.
    const elwynn = data.zoneById.get(ELWYNN);
    if (!elwynn) throw new Error("no zone");
    const openFrom = async (shown: string) => {
      const from = [...data.maps.values()].find((each) => each.name === shown);
      const at = from ? worldToMap(from, zoneToWorld(elwynn, 60, 40)) : null;
      if (!at) throw new Error("no spot");
      const fit = screen.getByRole("button", { name: MAP_MESSAGES.fitLabel });
      if (!fit.props.accessibilityState?.disabled) await fireEvent.press(fit);
      await tapMap({ x: (at.x / 100) * 375, y: (500 - 250) / 2 + (at.y / 100) * 250 });
    };
    await openFrom(mapName());
    await waitFor(() => expect(mapName()).toBe("Eastern Kingdoms"));
    await openFrom("Eastern Kingdoms");
    await waitFor(() => expect(mapName()).toBe("Elwynn Forest"));
    // The walking routes arrive and the route settles while the player is choosing: its zoom must not take the map away.
    await act(async () => release());
    await settle();
    await settle();
    expect(mapName()).toBe("Elwynn Forest");
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_PICK_BANNER.cancel }));
    await waitFor(() => expect(screen.queryByTestId(D.stripPlanning, HIDDEN)).toBeNull());
    await settle();
    expect(mapName()).toBe("Elwynn Forest");
  });

  it("keeps the banner and Cancel inside a scrolling strip at the largest text size", async () => {
    const dimensions = jest.spyOn(ReactNative, "useWindowDimensions").mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: 3 });
    try {
      await chooseOnMapFor(D.from);
      const style = ReactNative.StyleSheet.flatten(bannerText().props.style);
      expect(style.maxHeight).toBeLessThanOrEqual(812 * 0.25);
      expect(screen.getByRole("button", { name: DIRECTIONS_PICK_BANNER.cancel })).toBeTruthy();
    } finally {
      dimensions.mockRestore();
    }
  });
});
