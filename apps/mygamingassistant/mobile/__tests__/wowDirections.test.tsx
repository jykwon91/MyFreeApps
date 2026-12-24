import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { PLAYER_SETTINGS_STORAGE_KEY, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import ReactNative, { AccessibilityInfo, StyleSheet } from "react-native";
import { MAP_ANNOUNCE_DELAY_MS, MAP_MESSAGES, MAP_TEST_IDS } from "../src/constants/wowMap";
import { DIRECTIONS_MESSAGES, DIRECTIONS_TEST_IDS } from "../src/constants/wowDirections";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/map";
const HIDDEN = { includeHiddenElements: true };
const ELWYNN = 1429;
const D = DIRECTIONS_TEST_IDS;
const GOLDSHIRE: Partial<PlayerSettings> = { zoneId: ELWYNN, position: { x: 42, y: 65 } };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const announceQueued = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const settle = () => act(async () => jest.advanceTimersByTimeAsync(MAP_ANNOUNCE_DELAY_MS));

/** The website's own walk file for a continent, as the phone's loader hands it over once it has inflated it. */
function walkFile(mapId: number): ArrayBuffer {
  const bytes = gunzipSync(readFileSync(join(__dirname, "../../frontend/public/wow-walk", `${mapId}.walk`)));
  return new Uint8Array(bytes).buffer;
}
const walkGraph = jest.spyOn(getWowPlatform().dataFiles as { walkGraph: (mapId: number) => Promise<ArrayBuffer> }, "walkGraph");

function savePlayer(patch: Partial<PlayerSettings> = {}) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", zoneId: null, level: 10, position: null, characterSlug: null, ...patch });
}
async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByTestId(MAP_TEST_IDS.where, HIDDEN);
}
const openDirectionsToMaximillian = () => fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_COPY.directionsTo("Maximillian Crowe") })[0]);
const stepLabels = () => within(screen.getByTestId(D.steps, HIDDEN)).getAllByLabelText(/^Step \d+ of \d+: /, HIDDEN).map((node) => String(node.props.accessibilityLabel));

beforeEach(() => {
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  announceQueued.mockClear();
  walkGraph.mockReset();
  walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
  serve({ "GET /wow/map-captures": () => ({ status: 200, data: { captures: [] } }) });
});

describe("walk files loading", () => {
  // First in the file: the continent's graph, once loaded, is kept for the rest of the run.
  it("draws the outline of the steps while the walking routes load, says when they didn't, and a retry shows the steps", async () => {
    savePlayer(GOLDSHIRE);
    let fail: (reason: Error) => void = () => undefined;
    walkGraph.mockReturnValueOnce(new Promise<ArrayBuffer>((_resolve, reject) => (fail = reject)));
    await open();
    await openDirectionsToMaximillian();
    expect(screen.getByTestId(D.skeleton, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(D.skeletonStep, HIDDEN)).toHaveLength(3);
    expect(screen.getByLabelText(DIRECTIONS_COPY.findingWalk, HIDDEN)).toBeTruthy();
    await act(async () => fail(new Error("offline")));
    expect(screen.queryByTestId(D.skeleton, HIDDEN)).toBeNull();
    expect(await screen.findByText(DIRECTIONS_COPY.walkLoadFailed)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.retry }));
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
    expect(screen.queryByText(DIRECTIONS_COPY.walkLoadFailed)).toBeNull();
    expect(walkGraph).toHaveBeenCalledTimes(2);
  });
});

describe("opening directions", () => {
  it("opens from a place in the list, in place of Find and the tabs, with the route from where you are", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    expect(screen.queryByLabelText(MAP_MESSAGES.searchLabel)).toBeNull();
    expect(screen.queryByRole("tab", { name: MAP_MESSAGES.tabMap })).toBeNull();
    // From already says where you are, so the row that does leaves the room to the route.
    expect(screen.queryByTestId(MAP_TEST_IDS.where, HIDDEN)).toBeNull();
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
    expect(screen.getByTestId(D.to)).toHaveDisplayValue("Maximillian Crowe");
    expect(await screen.findByTestId(D.steps, HIDDEN)).toHaveAccessibleName(DIRECTIONS_COPY.stepsLabel);
    expect(stepLabels()[0]).toMatch(/^Step 1 of \d+: Walk ~\d+ yd to Maximillian Crowe/);
  });

  it("opens from the picked place's card on the Map tab", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.press(screen.getAllByRole("button", { name: MAP_MESSAGES.showOnMapLabel("Maximillian Crowe") })[0]);
    await fireEvent.press(within(screen.getByTestId(MAP_TEST_IDS.card, HIDDEN)).getByRole("button", { name: DIRECTIONS_COPY.directionsTo("Maximillian Crowe") }));
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    expect(screen.queryByTestId(MAP_TEST_IDS.card, HIDDEN)).toBeNull();
  });

  it("says a start is needed when you haven't said where you are", async () => {
    savePlayer();
    await open(`${PAGE}?npc=448`);
    await fireEvent.press(within(screen.getByTestId(MAP_TEST_IDS.card, HIDDEN)).getByRole("button", { name: /^Directions to / }));
    expect(await screen.findByText(DIRECTIONS_COPY.needStart)).toBeTruthy();
    expect(screen.queryByTestId(D.steps, HIDDEN)).toBeNull();
    expect(screen.getByRole("button", { name: DIRECTIONS_COPY.swap })).toBeDisabled();
  });

  it("ignores a link's ?dir=1, since the phone's links open the map, until you ask for directions", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?to=place:zone-${ELWYNN}&dir=1`);
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it("closes on Close and puts the list back where it was, and Back closes it before leaving", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await fireEvent.press(await screen.findByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
    expect(screen.getByLabelText(MAP_MESSAGES.searchLabel)).toBeTruthy();
    expect(screen.getByTestId(MAP_TEST_IDS.where, HIDDEN)).toBeTruthy();
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap })).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }));
    await openDirectionsToMaximillian();
    await act(async () => router.back());
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen).not.toHavePathname(PAGE);
  });
});

describe("at the largest text size", () => {
  it("gives the heading the whole width, with Close under it, so its word isn't broken", async () => {
    const dimensions = jest.spyOn(ReactNative, "useWindowDimensions").mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: 3 });
    try {
      savePlayer(GOLDSHIRE);
      await open();
      await openDirectionsToMaximillian();
      const heading = await screen.findByRole("header", { name: DIRECTIONS_COPY.heading });
      expect(StyleSheet.flatten(heading.parent?.props.style)).toMatchObject({ flexDirection: "column" });
      expect(StyleSheet.flatten(heading.props.style).flex).toBeUndefined();
    } finally {
      dimensions.mockRestore();
    }
  });
});

describe("From and To", () => {
  it("lists matches under the box being typed in, hides the other box, and a pick changes the route", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    const fromBox = screen.getByTestId(D.from);
    await fireEvent(fromBox, "focus");
    await fireEvent.changeText(fromBox, "Stormwind City");
    // The box typed in is the same one once the matches are listed: a new one would have lost the keyboard.
    expect(screen.getByTestId(D.from)).toBe(fromBox);
    expect(screen.queryByTestId(D.to)).toBeNull();
    expect(screen.queryByTestId(D.swap)).toBeNull();
    expect(await screen.findByTestId(MAP_TEST_IDS.searchResults, HIDDEN)).toBeTruthy();
    await fireEvent.press((await screen.findAllByRole("button", { name: /^Stormwind City/ }))[0]);
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(/Stormwind City/);
    expect(screen.getByTestId(D.to)).toBeTruthy();
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
  });

  it("offers Your location for From once a spot is saved, and takes it", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent(screen.getByTestId(D.from), "focus");
    await fireEvent.changeText(screen.getByTestId(D.from), "Stormwind City");
    await fireEvent.press((await screen.findAllByRole("button", { name: /^Stormwind City/ }))[0]);
    await fireEvent(screen.getByTestId(D.from), "focus");
    await fireEvent.changeText(screen.getByTestId(D.from), "");
    await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^${DIRECTIONS_COPY.yourLocation}`) }));
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
  });

  it("swaps the ends", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.swap }));
    expect(screen.getByTestId(D.to)).not.toHaveDisplayValue("Maximillian Crowe");
    expect(screen.getByTestId(D.from)).toHaveDisplayValue("Maximillian Crowe");
  });

  it("says what it can't read when Enter is pressed on text that is no place", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent(screen.getByTestId(D.to), "focus");
    await fireEvent.changeText(screen.getByTestId(D.to), "zzzqqq nothing");
    await fireEvent(screen.getByTestId(D.to), "submitEditing");
    expect(screen.getByLabelText(/error: /)).toBeTruthy();
    expect(screen.getByTestId(D.to)).toHaveDisplayValue("zzzqqq nothing");
  });
});

describe("announcements", () => {
  it("says the route once it is ready, not on opening, and again when it changes", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await settle();
    const ready = (text: string) => text.startsWith(DIRECTIONS_COPY.routeReady(1).split(":")[0]);
    const said = () => [...announce.mock.calls, ...announceQueued.mock.calls].map(([text]) => String(text)).filter(ready);
    expect(said()).toHaveLength(1);
    expect(said()[0]).toContain(DIRECTIONS_MESSAGES.routeEnds("Your location", "Maximillian Crowe").split(",")[1]);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.swap }));
    await settle();
    expect(said()).toHaveLength(2);
  });

  it("says your location is set, not that the route is ready again, when the start is only written another way", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent(screen.getByTestId(D.from), "focus");
    await fireEvent.changeText(screen.getByTestId(D.from), "Goldshire");
    await fireEvent.press((await screen.findAllByRole("button", { name: /^Goldshire/ }))[0]);
    await settle();
    announce.mockClear();
    announceQueued.mockClear();
    await fireEvent.press(screen.getByText(DIRECTIONS_COPY.setAsMyLocation));
    await settle();
    const all = [...announce.mock.calls, ...announceQueued.mock.calls].map(([text]) => String(text));
    expect(all.filter((text) => text.startsWith(DIRECTIONS_MESSAGES.locationSet("").trim()))).toHaveLength(1);
    expect(all.filter((text) => text.startsWith("Route ready"))).toHaveLength(0);
  });
});
