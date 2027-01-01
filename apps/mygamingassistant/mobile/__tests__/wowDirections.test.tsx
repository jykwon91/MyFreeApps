import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { PLAYER_SETTINGS_STORAGE_KEY, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import ReactNative, { AccessibilityInfo, SectionList, StyleSheet } from "react-native";
import * as trip from "@mygamingassistant/api-client/wow/worldMap/trip";
import type { ComponentProps } from "react";
import type DirectionsSteps from "../src/features/wow/worldMap/directions/DirectionsSteps";
import type { Directions } from "@mygamingassistant/api-client/wow/worldMap/directions";
import * as directions from "@mygamingassistant/api-client/wow/worldMap/directions";
import { WalkFileVersionError } from "@mygamingassistant/api-client/wow/worldMap/WalkFileVersionError";
import { unknownEndpointMessage } from "@mygamingassistant/api-client/wow/worldMap/endpointSubmit";
import { resetLoadedWalkGraphs } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import { MAP_ANNOUNCE_DELAY_MS, MAP_MESSAGES, MAP_SCROLL_RESTORE_TRIES, MAP_TEST_IDS } from "../src/constants/wowMap";
import { DIRECTIONS_MESSAGES, DIRECTIONS_TEST_IDS } from "../src/constants/wowDirections";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { spyOnWalkGraph, walkFile } from "../test-support/wowWalkFiles";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/features/wow/worldMap/directions/DirectionsSteps", () => {
  const actual = jest.requireActual("../src/features/wow/worldMap/directions/DirectionsSteps");
  const { WALK_STATUS } = jest.requireActual("@mygamingassistant/api-client/wow/hooks/useWalkGraphs");
  return {
    __esModule: true,
    default: (props: ComponentProps<typeof DirectionsSteps>) => {
      mockStepsRenders.push({
        fromTitle: props.from?.title ?? null,
        toTitle: props.to.title,
        directions: props.directions,
        isPlanning: props.isPlanning,
        isLoadingWalks: props.walkStatus === WALK_STATUS.loading,
      });
      return actual.default(props);
    },
  };
});
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/map";
const HIDDEN = { includeHiddenElements: true };
const ELWYNN = 1429;
const STORMWIND = 1453;
const D = DIRECTIONS_TEST_IDS;
const GOLDSHIRE: Partial<PlayerSettings> = { zoneId: ELWYNN, position: { x: 42, y: 65 } };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const announceQueued = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const settle = () => act(async () => jest.advanceTimersByTimeAsync(MAP_ANNOUNCE_DELAY_MS));

const walkGraph = spyOnWalkGraph();
const routeAnnounced = (text: string) => text.startsWith(DIRECTIONS_COPY.routeReady(1).split(":")[0]);
const said = () => [...announce.mock.calls, ...announceQueued.mock.calls].map(([text]) => String(text)).filter(routeAnnounced);

/** What the steps were drawn with, on every commit: a wrong frame is as visible to the player as a wrong settled screen. */
interface StepsRender {
  fromTitle: string | null;
  toTitle: string;
  directions: Directions | null | undefined;
  isPlanning: boolean;
  isLoadingWalks: boolean;
}
const mockStepsRenders: StepsRender[] = [];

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
  mockStepsRenders.length = 0;
  walkGraph.mockReset();
  walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
  serve({ "GET /wow/map-captures": () => ({ status: 200, data: { captures: [] } }) });
});

describe("walk files loading", () => {
  // First in the file: the continent's graph, once loaded, is kept for the rest of the run.
  it("draws the outline of the steps while the walking routes load, says when they didn't, and a retry shows the steps", async () => {
    resetLoadedWalkGraphs();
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

describe("walk files that didn't load, with no route either", () => {
  afterEach(() => resetLoadedWalkGraphs());

  it("still says so with a Retry under the steps, and the Retry takes the message away", async () => {
    resetLoadedWalkGraphs();
    savePlayer(GOLDSHIRE);
    walkGraph.mockRejectedValue(new Error("offline"));
    await open();
    await openDirectionsToMaximillian();
    await screen.findByText(DIRECTIONS_COPY.walkLoadFailed);
    await fireEvent(screen.getByTestId(D.to), "focus");
    await fireEvent.changeText(screen.getByTestId(D.to), "Zephras Isle");
    await fireEvent(screen.getByTestId(D.to), "submitEditing");
    expect(await screen.findByText(DIRECTIONS_COPY.noRoute("Your location", "Zephras Isle", "Alliance"))).toBeTruthy();
    expect(screen.getByText(DIRECTIONS_COPY.walkLoadFailed)).toBeTruthy();
    walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.retry }));
    await waitFor(() => expect(screen.queryByText(DIRECTIONS_COPY.walkLoadFailed)).toBeNull());
    expect(screen.getByText(DIRECTIONS_COPY.noRoute("Your location", "Zephras Isle", "Alliance"))).toBeTruthy();
  });
});

describe("walk files of a layout the app can't read", () => {
  // The app remembers that file for the rest of the run, which must not reach the tests after this one.
  afterEach(() => resetLoadedWalkGraphs());

  it("says to update the app, with no Retry, and the steps are straight lines", async () => {
    resetLoadedWalkGraphs();
    savePlayer(GOLDSHIRE);
    walkGraph.mockRejectedValue(new WalkFileVersionError());
    await open();
    await openDirectionsToMaximillian();
    expect(await screen.findByText(DIRECTIONS_COPY.walkAppOutdated)).toBeTruthy();
    expect(screen.queryByRole("button", { name: DIRECTIONS_COPY.retry })).toBeNull();
    expect(screen.queryByText(DIRECTIONS_COPY.walkLoadFailed)).toBeNull();
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
  });
});

describe("planning the route", () => {
  it("searches for a route once when directions open", async () => {
    const plan = jest.spyOn(directions, "planDirections");
    try {
      savePlayer(GOLDSHIRE);
      await open();
      plan.mockClear();
      await openDirectionsToMaximillian();
      await screen.findByTestId(D.steps, HIDDEN);
      expect(plan).toHaveBeenCalledTimes(1);
    } finally {
      plan.mockRestore();
    }
  });
});

describe("the list's place", () => {
  const SCROLLED = 640;
  const VIEWPORT = 600;
  const list = () => screen.getByTestId(MAP_TEST_IDS.list, HIDDEN);
  let responder: jest.SpyInstance | null = null;
  afterEach(() => responder?.mockRestore());
  const scrollTo = () => {
    const to = jest.fn();
    responder = jest.spyOn(SectionList.prototype, "getScrollResponder").mockReturnValue({ scrollTo: to } as unknown as ReturnType<SectionList["getScrollResponder"]>);
    return to;
  };

  async function scrollListAndOpenDirections() {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.press(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }));
    await fireEvent(list(), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: VIEWPORT } } });
    await fireEvent.scroll(list(), { nativeEvent: { contentOffset: { x: 0, y: SCROLLED } } });
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
  }

  it("is put back after Close, once the rows are laid out far enough to scroll there, not at the first few", async () => {
    await scrollListAndOpenDirections();
    await fireEvent(list(), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: VIEWPORT } } });
    const scrolled = scrollTo();
    await fireEvent(list(), "contentSizeChange", 375, VIEWPORT);
    expect(scrolled).not.toHaveBeenCalled();
    await fireEvent(list(), "contentSizeChange", 375, SCROLLED + VIEWPORT + 200);
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(scrolled).toHaveBeenCalledWith({ y: SCROLLED, animated: false });
    await fireEvent(list(), "contentSizeChange", 375, SCROLLED + VIEWPORT + 400);
    expect(scrolled).toHaveBeenCalledTimes(1);
  });

  it("is not put back once the player has taken hold of the list", async () => {
    await scrollListAndOpenDirections();
    await fireEvent(list(), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: VIEWPORT } } });
    const scrolled = scrollTo();
    await fireEvent(list(), "scrollBeginDrag");
    await fireEvent(list(), "contentSizeChange", 375, SCROLLED + VIEWPORT + 200);
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("is put back as far as it can go when the rows never get tall enough", async () => {
    await scrollListAndOpenDirections();
    await fireEvent(list(), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: VIEWPORT } } });
    const scrolled = scrollTo();
    for (let layout = 1; layout < MAP_SCROLL_RESTORE_TRIES; layout += 1) {
      await fireEvent(list(), "contentSizeChange", 375, VIEWPORT + layout);
    }
    expect(scrolled).not.toHaveBeenCalled();
    await fireEvent(list(), "contentSizeChange", 375, VIEWPORT + MAP_SCROLL_RESTORE_TRIES);
    expect(scrolled).toHaveBeenCalledTimes(1);
  });
});

describe("opening directions", () => {
  it("opens from a place in the list, in place of Find and the tabs, with the route from where you are", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    expect(screen.queryByLabelText(MAP_MESSAGES.searchLabel)).toBeNull();
    // The screen's Map / List tabs give way to Directions' own Steps / Map.
    expect(screen.queryByRole("tab", { name: MAP_MESSAGES.tabList })).toBeNull();
    expect(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabSteps, selected: true })).toBeTruthy();
    // From already says where you are, so the row that does leaves the room to the route.
    expect(screen.queryByTestId(MAP_TEST_IDS.where, HIDDEN)).toBeNull();
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
    expect(screen.getByTestId(D.to)).toHaveDisplayValue("Maximillian Crowe");
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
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

  it("keeps Close in reach while a box is being typed in: the first press ends the typing, the next closes", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent(screen.getByTestId(D.from), "focus");
    await fireEvent.changeText(screen.getByTestId(D.from), "Stormwind City");
    expect(screen.getByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
    expect(screen.getByTestId(D.to)).toBeTruthy();
    expect(screen.getByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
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
    const shortcuts = (await screen.findAllByRole("button")).filter((button) => String(button.props.accessibilityLabel).startsWith(DIRECTIONS_COPY.yourLocation));
    expect(shortcuts).toHaveLength(1);
    await fireEvent.press(shortcuts[0]);
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
  });

  it("swaps the ends", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.swap }));
    expect(screen.getByTestId(D.to)).toHaveDisplayValue("Near Goldshire");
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
    expect(String(screen.getByTestId(D.to).props.accessibilityLabel)).toContain(`error: ${unknownEndpointMessage("zzzqqq nothing")}`);
    expect(screen.getByTestId(D.to)).toHaveDisplayValue("zzzqqq nothing");
  });
});

describe("announcements", () => {

  it("says nothing of the route on opening it with the walking routes already loaded, and says the new one when it changes", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await settle();
    expect(said()).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.swap }));
    await settle();
    expect(said()).toHaveLength(1);
    expect(said()[0]).toContain(DIRECTIONS_MESSAGES.routeEnds("Maximillian Crowe", "Near Goldshire").split(",")[1]);
  });

  it("says the first route when a start is chosen after opening with none", async () => {
    savePlayer();
    await open(`${PAGE}?npc=448`);
    await fireEvent.press(within(screen.getByTestId(MAP_TEST_IDS.card, HIDDEN)).getByRole("button", { name: /^Directions to / }));
    expect(await screen.findByText(DIRECTIONS_COPY.needStart)).toBeTruthy();
    await settle();
    expect(said()).toHaveLength(0);
    await fireEvent(screen.getByTestId(D.from), "focus");
    await fireEvent.changeText(screen.getByTestId(D.from), "Goldshire");
    await fireEvent.press((await screen.findAllByRole("button", { name: /^Goldshire/ }))[0]);
    await screen.findByTestId(D.steps, HIDDEN);
    await settle();
    expect(said()).toHaveLength(1);
  });

  it("says nothing of the route on opening it either when the walking routes load after it opens", async () => {
    resetLoadedWalkGraphs();
    savePlayer(GOLDSHIRE);
    let arrive: (bytes: ArrayBuffer) => void = () => undefined;
    walkGraph.mockReturnValueOnce(new Promise<ArrayBuffer>((resolve) => (arrive = resolve)));
    await open();
    await openDirectionsToMaximillian();
    expect(screen.getByTestId(D.skeleton, HIDDEN)).toBeTruthy();
    await act(async () => arrive(walkFile(0)));
    await screen.findByTestId(D.steps, HIDDEN);
    await settle();
    expect(said()).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.swap }));
    await settle();
    expect(said()).toHaveLength(1);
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

describe("the zoom a closed Directions leaves waiting", () => {
  const STORMWIND_NPC = "Dungar Longdrink";
  const CANVAS_HEIGHT = 500;
  const CARD_HEIGHT = 212;
  const showOnMap = async (name: string) => fireEvent.press((await screen.findAllByRole("button", { name: MAP_MESSAGES.showOnMapLabel(name) }))[0]);
  /** Lays the map out as on a phone, which the test renderer doesn't, so a zoom waiting for it can land. */
  const layOut = () => fireEvent(screen.getByTestId(MAP_TEST_IDS.canvas, HIDDEN), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: CANVAS_HEIGHT } } });
  const measureCard = () => fireEvent(screen.getByTestId(MAP_TEST_IDS.card, HIDDEN), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: CARD_HEIGHT } } });
  const fitButton = () => screen.getByRole("button", { name: MAP_MESSAGES.fitLabel });

  async function openAndCloseDirections() {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    await fireEvent.press(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }));
  }

  /** The map's marker for the Stormwind place: labelled with its name, then where it is. */
  function stormwindMarkers() {
    return screen
      .queryAllByLabelText(STORMWIND_NPC, { ...HIDDEN, exact: false })
      .filter((marker) => String(marker.props.accessibilityLabel).startsWith(`${STORMWIND_NPC}, `) && String(marker.props.accessibilityLabel).includes("Stormwind City"));
  }

  it("is replaced by a later Show on map, which zooms to its place and still shows it after another settle", async () => {
    await openAndCloseDirections();
    await showOnMap(STORMWIND_NPC);
    await settle();
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
    expect(stormwindMarkers()).toHaveLength(1);
    await layOut();
    await measureCard();
    expect(fitButton()).toBeEnabled();
    await settle();
    expect(stormwindMarkers()).toHaveLength(1);
    expect(fitButton()).toBeEnabled();
    // The directions' own zoom is gone: Goldshire's map, opened now, is not zoomed to the trip.
    await act(async () => router.setParams({ m: String(ELWYNN) }));
    await layOut();
    expect(fitButton()).toBeDisabled();
  });

  it("is replaced by a later Find's Show all, whose zoom lands, and the directions' zoom lands on no map after it", async () => {
    await openAndCloseDirections();
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "warlock trainer");
    await fireEvent.press(await screen.findByRole("button", { name: /^Show all \d+ on the map$/ }));
    await settle();
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
    await layOut();
    expect(fitButton()).toBeEnabled();
    await settle();
    await act(async () => router.setParams({ m: String(ELWYNN) }));
    await layOut();
    expect(fitButton()).toBeDisabled();
  });

  it("is retired by a Show on map with nothing to zoom to, so it lands on no map later", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_COPY.directionsTo(STORMWIND_NPC) })[0]);
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    await fireEvent.press(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }));
    const poiFit = jest.spyOn(trip, "poiFit").mockReturnValue(null);
    try {
      await showOnMap("Maximillian Crowe");
      await settle();
      // The directions' zoom (Stormwind's map) waits for that map: opened now, it must not be zoomed.
      await act(async () => router.setParams({ m: String(STORMWIND) }));
      await layOut();
      await measureCard();
      await settle();
      expect(fitButton()).toBeDisabled();
    } finally {
      poiFit.mockRestore();
    }
  });
});

describe("the steps on every commit", () => {
  /** A frame that draws steps (or "no route") without being an outline: what the player reads as the answer. */
  const answered = () => mockStepsRenders.filter((render) => render.fromTitle !== null && !render.isPlanning && !render.isLoadingWalks);
  const lastAnswer = () => answered().at(-1)?.directions;

  it("shows the steps of the trip the boxes show after swapping and swapping back, never the other trip's", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await settle();
    const there = lastAnswer();
    const swap = () => fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.swap }));
    await swap();
    await settle();
    const back = lastAnswer();
    expect(there).toBeTruthy();
    expect(back).toBeTruthy();
    expect(back).not.toEqual(there);
    mockStepsRenders.length = 0;
    // Back to the first trip, then again to the second, which is planned already: it is ready on the commit that changes the boxes.
    await swap();
    await settle();
    await swap();
    await settle();
    const frames = answered();
    expect(frames.length).toBeGreaterThan(0);
    for (const frame of frames) {
      expect(frame.directions).toEqual(frame.fromTitle === "Maximillian Crowe" ? back : there);
    }
  });

  it("shows no 'no route' text and says nothing when directions are closed and opened again to the same place", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await settle();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    await fireEvent.press(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }));
    mockStepsRenders.length = 0;
    await openDirectionsToMaximillian();
    await screen.findByTestId(D.steps, HIDDEN);
    await settle();
    expect(mockStepsRenders.length).toBeGreaterThan(0);
    expect(mockStepsRenders.filter((render) => render.directions == null && !render.isPlanning && !render.isLoadingWalks)).toEqual([]);
    expect(said()).toHaveLength(0);
  });
});
