import { DEFAULT_MAP_LAYERS, MAP_LAYERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/worldMap/layerCatalog";
import { PLAYER_SETTINGS_STORAGE_KEY, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION, type MapPoi, type WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { loadCreatures } from "@mygamingassistant/api-client/wow/worldMap/loadCreatures";
import { loadWorldMap } from "@mygamingassistant/api-client/wow/worldMap/loadWorldMap";
import { worldToMap } from "@mygamingassistant/api-client/wow/worldMap/mapGeometry";
import { clusterFit } from "@mygamingassistant/api-client/wow/worldMap/markerClusters";
import { MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import { zoneToWorld } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { placeZoneLabels, zoneLabels } from "@mygamingassistant/api-client/wow/worldMap/zoneLabels";
import { baseApi } from "@platform/core/store/baseApi";
import { spacing } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import React from "react";
import ReactNative, { AccessibilityInfo, Keyboard, StyleSheet } from "react-native";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { MAP_ANNOUNCE_DELAY_MS, MAP_CANVAS, MAP_GESTURE_IDS, MAP_MESSAGES, MAP_TEST_IDS } from "../src/constants/wowMap";
import { store } from "../src/lib/store";
import { mapCanvasMinHeight, mapCardMaxHeight } from "../src/utils/mapCanvasMinHeight";
import { mapFrame } from "../src/utils/worldMapScreen";
import { defaultLayerPins } from "../test-support/continentPins";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loaders, which a test can make fail for one call or count.
jest.mock("@mygamingassistant/api-client/wow/worldMap/loadWorldMap", () => ({
  loadWorldMap: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/worldMap/loadWorldMap").loadWorldMap),
}));
jest.mock("@mygamingassistant/api-client/wow/worldMap/loadCreatures", () => ({
  loadCreatures: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/worldMap/loadCreatures").loadCreatures),
}));

const PAGE = "/wow-forever/map";
const HIDDEN = { includeHiddenElements: true };
const CAPTURES = "GET /wow/map-captures";
const ELWYNN = 1429;
const T = MAP_TEST_IDS;
const loadMap = jest.mocked(loadWorldMap);
const loadNpcs = jest.mocked(loadCreatures);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const announceQueued = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const dismissKeyboard = jest.spyOn(Keyboard, "dismiss");
const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => undefined);
let data: WorldMapData;

const GOLDSHIRE: Partial<PlayerSettings> = { zoneId: ELWYNN, position: { x: 42, y: 65 } };

function savePlayer(patch: Partial<PlayerSettings> = {}) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", zoneId: null, level: 10, position: null, characterSlug: null, ...patch });
}
const savedPlayer = () => readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => raw as PlayerSettings, null);
const poiNamed = (name: string): MapPoi => {
  const poi = [...data.poiById.values()].find((p) => p.name === name);
  if (!poi) throw new Error(`no ${name}`);
  return poi;
};
const tab = (name: string) => fireEvent.press(screen.getByRole("tab", { name }));
const settle = () => act(async () => jest.advanceTimersByTimeAsync(MAP_ANNOUNCE_DELAY_MS));
const CANVAS_HEIGHT = 500;
const CARD_HEIGHT = 212;
/** Lays the map out as on a phone, which the test renderer doesn't. */
const layOut = () => fireEvent(screen.getByTestId(T.canvas, HIDDEN), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: CANVAS_HEIGHT } } });
const card = () => within(screen.getByTestId(T.card, HIDDEN));
interface DrawnNode {
  props: { content?: unknown };
  children?: readonly unknown[];
}
/** The first text drawn inside an SVG element (react-native-svg keeps it in a span's `content`): a cluster's count. */
const textIn = (node: DrawnNode): string | null => {
  if (typeof node.props.content === "string") return node.props.content;
  for (const child of node.children ?? []) {
    const found = typeof child === "object" && child !== null ? textIn(child as DrawnNode) : null;
    if (found) return found;
  }
  return null;
};
/** Lays the picked place's card out, which the map waits for before it looks at the place. */
const measureCard = () => fireEvent(screen.getByTestId(T.card, HIDDEN), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: CARD_HEIGHT } } });
/** Where a map percent is on the laid-out canvas at the whole-map zoom: the 3:2 picture fills its width, centred down it. */
const onScreen = (x: number, y: number) => {
  const height = (375 * 2) / 3;
  return { x: (x / 100) * 375, y: (500 - height) / 2 + (y / 100) * height };
};
/** A gesture at a canvas point; the gestures' area starts past the edge left to the system's swipe back. */
const gesture = (id: string, at: { x: number; y: number }) =>
  act(async () => fireGestureHandler(getByGestureTestId(id), [{ x: at.x - MAP_CANVAS.backSwipeEdge, y: at.y }, { x: at.x - MAP_CANVAS.backSwipeEdge, y: at.y }]));

async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByTestId(T.where, HIDDEN);
}

beforeAll(async () => {
  data = await jest.requireActual<{ loadWorldMap: typeof loadWorldMap }>("@mygamingassistant/api-client/wow/worldMap/loadWorldMap").loadWorldMap();
});

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, MAP_LAYERS_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  loadMap.mockClear();
  loadNpcs.mockClear();
  announce.mockClear();
  announceQueued.mockClear();
  dismissKeyboard.mockClear();
  focus.mockClear();
  serve({ [CAPTURES]: () => ({ status: 200, data: { captures: [] } }) });
});

describe("opening the World Map", () => {
  it("is in the WoW menu's Start here with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^World Map, Find an NPC, service or place and see it on the map\./ }));
    expect(await screen.findByTestId(T.screen, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("draws the outline while the data loads, then the where row, Find, the tabs and the list", async () => {
    let release: () => void = () => undefined;
    loadMap.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(data))));
    await renderApp(PAGE);
    expect(screen.getByTestId(T.skeleton, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(T.skeletonRow, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.queryByTestId(T.skeletonMap, HIDDEN)).toBeNull();
    await act(async () => release());
    expect(await screen.findByTestId(T.where, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(T.skeleton, HIDDEN)).toBeNull();
    expect(screen.getByLabelText(MAP_MESSAGES.searchLabel)).toBeTruthy();
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it("keeps the Map and List tabs outside the scrolling chrome, so a large text size can't push them out of reach", async () => {
    await renderApp(PAGE);
    const tabs = await screen.findByTestId(T.tabs, HIDDEN);
    const chrome = screen.getByTestId(T.chrome, HIDDEN);
    expect(within(chrome).queryByTestId(T.tabs, HIDDEN)).toBeNull();
    expect(within(tabs).getByRole("tab", { name: MAP_MESSAGES.tabList })).toBeTruthy();
    expect(within(chrome).getByLabelText(MAP_MESSAGES.searchLabel)).toBeTruthy();
  });

  it.each([`${PAGE}?m=${ELWYNN}`, `${PAGE}?npc=448`, `${PAGE}?to=pt:${ELWYNN},42.1,65.9`, `${PAGE}?view=map`])(
    "outlines the Map tab while the data loads for %s, which opens on it",
    async (path) => {
      let release: () => void = () => undefined;
      loadMap.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(data))));
      await renderApp(path);
      expect(screen.getByTestId(T.skeletonMap, HIDDEN)).toBeTruthy();
      expect(screen.queryAllByTestId(T.skeletonRow, HIDDEN)).toHaveLength(0);
      await act(async () => release());
      expect(await screen.findByTestId(T.where, HIDDEN)).toBeTruthy();
      expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
    },
  );

  it("says when the data didn't load, and tries again in place", async () => {
    loadMap.mockRejectedValueOnce(new Error("offline"));
    await renderApp(PAGE);
    expect(await screen.findByText(WORLD_MAP_COPY.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.retry }));
    expect(await screen.findByTestId(T.where, HIDDEN)).toBeTruthy();
    expect(loadMap).toHaveBeenCalledTimes(2);
  });

  it("still works when the Forever locations don't load, and says it shows Classic ones only", async () => {
    savePlayer(GOLDSHIRE);
    serve({ [CAPTURES]: () => ({ status: 500, data: {} }) });
    await open();
    expect(await screen.findByText(WORLD_MAP_COPY.capturesFailed)).toBeTruthy();
    expect(screen.getByText(WORLD_MAP_COPY.nearestHeading)).toBeTruthy();
  });

  it("asks where you are before it can say what's nearest, and the button opens the question", async () => {
    savePlayer();
    await open();
    expect(screen.getByText(MAP_MESSAGES.noZone)).toBeTruthy();
    expect(screen.queryByText(WORLD_MAP_COPY.nearestHeading)).toBeNull();
    expect(screen.getByTestId(T.where)).toHaveAccessibleName(`${MAP_MESSAGES.whereLabel}: ${MAP_MESSAGES.whereUnset} · Alliance warlock · level 10`);
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.setWhere }));
    expect(await screen.findByTestId(T.whereSheet, HIDDEN)).toBeTruthy();
  });

  it("doesn't load the NPC index until the search is used", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    expect(loadNpcs).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "Hogger");
    expect(loadNpcs).toHaveBeenCalledTimes(1);
  });
  it("says when the NPC index didn't load for a search, and loads it again in place", async () => {
    savePlayer(GOLDSHIRE);
    loadNpcs.mockRejectedValueOnce(new Error("offline"));
    await open();
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "Hogger");
    expect(await screen.findByText(MAP_MESSAGES.searchNpcsFailed)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.retry }));
    expect(loadNpcs).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole("button", { name: /^Hogger/ })).toBeTruthy();
    expect(screen.queryByText(MAP_MESSAGES.searchNpcsFailed)).toBeNull();
  });
});

describe("the list", () => {
  it("shows the nearest of each service, Find, quests near you and dungeons, with how far and where each fact comes from", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    for (const heading of [WORLD_MAP_COPY.nearestHeading, WORLD_MAP_COPY.findHeading, WORLD_MAP_COPY.questsHeading, WORLD_MAP_COPY.instancesHeading]) {
      expect(screen.getByRole("header", { name: heading })).toBeTruthy();
    }
    const rows = screen.getAllByTestId(T.row, HIDDEN);
    expect(within(rows[0]).getByText("Maximillian Crowe")).toBeTruthy();
    expect(within(rows[0]).getByText(/^Goldshire, Elwynn Forest · ~\d+ yd away$/)).toBeTruthy();
    expect(within(rows[0]).getByText("Classic data")).toBeTruthy();
    expect(screen.getByText(WORLD_MAP_COPY.questsAtLevel(10, 2))).toBeTruthy();
  });

  it("says distances are from the middle of the zone when no spot is set, and offers to set it", async () => {
    savePlayer({ zoneId: ELWYNN });
    await open();
    expect(screen.getByText(`${MAP_MESSAGES.zoneCentre("Elwynn Forest")} ${MAP_MESSAGES.straightLine}`)).toBeTruthy();
  });

  it("changes what Find looks for, and says so when nothing matches, with a way back", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.press(screen.getByRole("switch", { name: WORLD_MAP_COPY.showAllClasses }));
    expect(screen.getByRole("button", { name: WORLD_MAP_COPY.resetFilters })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: WORLD_MAP_COPY.resetFilters }));
    expect(screen.getByRole("switch", { name: WORLD_MAP_COPY.showAllClasses })).not.toBeChecked();
  });

  it("opens the Map tab on a place's Show on map, zoomed in with its card, and the card goes back to the list", async () => {
    // The test renderer has no native views to hand out a handle for.
    jest.spyOn(ReactNative, "findNodeHandle").mockReturnValue(7);
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.press(screen.getAllByRole("button", { name: MAP_MESSAGES.showOnMapLabel("Maximillian Crowe") })[0]);
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
    expect(card().getByText("Maximillian Crowe")).toBeTruthy();
    expect(card().getByText(MAP_MESSAGES.coordinates("44.4", "66.2"))).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    // A screen reader is taken to the card, which says the place and where it is; that is said once, not announced as well.
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(focus).toHaveBeenCalledTimes(1);
    expect(announce).not.toHaveBeenCalledWith(expect.stringContaining("Maximillian Crowe"));
    expect(screen.getByLabelText(/^Maximillian Crowe, .*Goldshire, Elwynn Forest/, HIDDEN)).toBeTruthy();
    jest.mocked(ReactNative.findNodeHandle).mockRestore();
    await fireEvent.press(card().getByRole("button", { name: MAP_MESSAGES.backToList }));
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }).props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe("where you are", () => {
  it("sets your spot from a place's name, says so and updates the row", async () => {
    savePlayer();
    await open();
    await fireEvent.press(screen.getByTestId(T.where));
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.whereField), "Goldshire");
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.whereSet }));
    expect(savedPlayer()?.zoneId).toBe(ELWYNN);
    expect(announce).toHaveBeenCalledWith(MAP_MESSAGES.positionSaved("You're around Goldshire, Elwynn Forest (the middle of town)."));
    expect(screen.getByTestId(T.where)).toHaveAccessibleName(`${MAP_MESSAGES.whereLabel}: Elwynn Forest · Alliance warlock · level 10`);
    // Long zone names wrap (large text too) rather than being cut off.
    expect(within(screen.getByTestId(T.where)).getByText("Elwynn Forest · Alliance warlock · level 10")).not.toHaveProp("numberOfLines");
  });

  it("offers the right spelling of a misspelt place, and says what's wrong with what it can't read", async () => {
    savePlayer();
    await open();
    await fireEvent.press(screen.getByTestId(T.where));
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.whereField), "tirisfal glaeds");
    expect(screen.getByRole("button", { name: MAP_MESSAGES.whereDidYouMean("Tirisfal Glades") })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.whereField), "123, 456");
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.whereSet }));
    expect(screen.getByLabelText(/^Where are you\?, error: /)).toBeTruthy();
    expect(savedPlayer()?.zoneId).toBeNull();
  });
});

describe("searching", () => {
  it("says it's searching while the matches for what's typed are still being worked out", async () => {
    // What the search has caught up to: React defers the search behind the typing (useDeferredValue).
    let caughtUp: string | null = "";
    const deferred = jest.spyOn(React, "useDeferredValue").mockImplementation(<T,>(value: T) => (typeof value === "string" && caughtUp !== null ? (caughtUp as T) : value));
    try {
      await open();
      await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "Hogger");
      expect(screen.getByLabelText(MAP_MESSAGES.searching, HIDDEN)).toBeTruthy();
      expect(screen.queryByTestId(T.searchResults, HIDDEN)).toBeNull();
      // Said aloud (on iOS too) only once the search has lagged the typing for a while.
      expect(announceQueued).not.toHaveBeenCalledWith(MAP_MESSAGES.searching, expect.anything());
      await act(async () => jest.advanceTimersByTimeAsync(MAP_ANNOUNCE_DELAY_MS));
      expect(announceQueued).toHaveBeenCalledWith(MAP_MESSAGES.searching, { queue: true });
      expect(screen.queryByRole("tab", { name: MAP_MESSAGES.tabMap })).toBeNull();
      caughtUp = "Hogg";
      await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "Hogge");
      expect(screen.getByTestId(T.searchResults, HIDDEN)).toHaveProp("accessibilityState", expect.objectContaining({ busy: true }));
      expect(screen.getByLabelText(MAP_MESSAGES.searching, HIDDEN)).toBeTruthy();
      caughtUp = null;
      await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "Hogger");
      expect(screen.getByTestId(T.searchResults, HIDDEN)).toHaveProp("accessibilityState", expect.objectContaining({ busy: false }));
      expect(screen.queryByLabelText(MAP_MESSAGES.searching, HIDDEN)).toBeNull();
    } finally {
      deferred.mockRestore();
    }
  });

  it("lists NPCs and places for what's typed, in place of the tabs, and a pick shows it on the map", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "Maximillian");
    expect(screen.getByTestId(T.searchResults, HIDDEN)).toBeTruthy();
    expect(screen.queryByRole("tab", { name: MAP_MESSAGES.tabMap })).toBeNull();
    await settle();
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(MAP_MESSAGES.searchCount(1), { queue: true });
    await fireEvent.press(screen.getByRole("button", { name: /^Maximillian Crowe/ }));
    expect(screen.queryByTestId(T.searchResults, HIDDEN)).toBeNull();
    expect(card().getByText("Maximillian Crowe")).toBeTruthy();
    // The keyboard goes away with the matches, so it doesn't cover the map and the card.
    expect(dismissKeyboard).toHaveBeenCalled();
  });

  it("shows every match of a kind of NPC on the map, listed first in the list, until cleared", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "warlock trainer");
    await fireEvent.press(screen.getByRole("button", { name: /^Show all \d+ on the map$/ }));
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
    // The keyboard goes away, and the field still says what's shown.
    expect(dismissKeyboard).toHaveBeenCalled();
    expect(screen.getByLabelText(MAP_MESSAGES.searchLabel)).toHaveDisplayValue("warlock trainer");
    await tab(MAP_MESSAGES.tabList);
    expect(screen.getByRole("header", { name: WORLD_MAP_COPY.searchHeading("warlock trainer") })).toBeTruthy();
    // The list's own Clear search (the field's clear button, which does the same, comes first).
    const clears = screen.getAllByRole("button", { name: WORLD_MAP_COPY.clearSearch });
    await fireEvent.press(clears[clears.length - 1]);
    expect(screen.queryByRole("header", { name: WORLD_MAP_COPY.searchHeading("warlock trainer") })).toBeNull();
    expect(screen.getByLabelText(MAP_MESSAGES.searchLabel)).toHaveDisplayValue("");
  });

  it("clears the matches shown on the map from the field's clear button", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "warlock trainer");
    await fireEvent.press(screen.getByRole("button", { name: /^Show all \d+ on the map$/ }));
    await fireEvent.press(screen.getAllByRole("button", { name: WORLD_MAP_COPY.clearSearch })[0]);
    expect(screen.getByLabelText(MAP_MESSAGES.searchLabel)).toHaveDisplayValue("");
    await tab(MAP_MESSAGES.tabList);
    expect(screen.queryByRole("header", { name: WORLD_MAP_COPY.searchHeading("warlock trainer") })).toBeNull();
  });
});

describe("links", () => {
  it("opens a map from ?m= on the Map tab", async () => {
    await open(`${PAGE}?m=${ELWYNN}`);
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle("Elwynn Forest") })).toBeTruthy();
  });

  it("picks the NPC a ?npc= link names", async () => {
    const crowe = poiNamed("Maximillian Crowe");
    await open(`${PAGE}?npc=${crowe.npcId}`);
    expect(await screen.findByTestId(T.card, HIDDEN)).toBeTruthy();
    expect(card().getByText("Maximillian Crowe")).toBeTruthy();
  });

  it("picks the spawn on the zone a ?npc= link opens, for an NPC standing in more than one", async () => {
    const spawns = [...data.pois, ...data.questGivers];
    const spread = spawns.find((poi) => spawns.some((other) => other.npcId === poi.npcId && other.zone !== poi.zone));
    const later = spawns.filter((poi) => poi.npcId === spread?.npcId).at(-1);
    if (!spread || !later) throw new Error("no NPC standing in two zones");
    await open(`${PAGE}?m=${later.zone}&npc=${later.npcId}`);
    expect(await screen.findByTestId(T.card, HIDDEN)).toBeTruthy();
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle(data.maps.get(later.zone)?.name ?? "") })).toBeTruthy();
  });

  it("waits for the NPC index for an NPC that isn't a service or quest giver", async () => {
    await open(`${PAGE}?npc=448`);
    expect(loadNpcs).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId(T.card, HIDDEN)).toBeTruthy();
    expect(card().getByText("Hogger")).toBeTruthy();
    expect(screen.queryByText(WORLD_MAP_COPY.linkMissing)).toBeNull();
  });

  it("says it is finding a link's NPC while the NPC index loads, then picks it zoomed in", async () => {
    let release: () => void = () => undefined;
    const real = jest.requireActual<{ loadCreatures: typeof loadCreatures }>("@mygamingassistant/api-client/wow/worldMap/loadCreatures").loadCreatures;
    const raw = await real();
    loadNpcs.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(raw))));
    await open(`${PAGE}?npc=448`);
    expect(screen.getByText(MAP_MESSAGES.findingNpc)).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByTestId(T.card, HIDDEN)).toBeTruthy();
    expect(card().getByText("Hogger")).toBeTruthy();
    expect(screen.queryByText(MAP_MESSAGES.findingNpc)).toBeNull();
    await layOut();
    expect(screen.getByRole("button", { name: MAP_MESSAGES.fitLabel })).toBeDisabled();
    await measureCard();
    expect(screen.getByRole("button", { name: MAP_MESSAGES.fitLabel })).toBeEnabled();
  });

  it("drops a link's NPC still being found once you open a map yourself", async () => {
    let release: () => void = () => undefined;
    const real = jest.requireActual<{ loadCreatures: typeof loadCreatures }>("@mygamingassistant/api-client/wow/worldMap/loadCreatures").loadCreatures;
    const raw = await real();
    loadNpcs.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(raw))));
    const easternKingdoms = [...data.maps.values()].find((map) => map.name === "Eastern Kingdoms");
    await open(`${PAGE}?npc=448&m=${easternKingdoms?.id}`);
    expect(screen.getByText(MAP_MESSAGES.findingNpc)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.zones }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Elwynn Forest" }));
    expect(screen.queryByText(MAP_MESSAGES.findingNpc)).toBeNull();
    await act(async () => release());
    expect(screen.queryByTestId(T.card, HIDDEN)).toBeNull();
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle("Elwynn Forest") })).toBeTruthy();
  });

  it("offers to load the NPC index again when a link's NPC can't be looked for, and then picks it", async () => {
    loadNpcs.mockRejectedValueOnce(new Error("offline"));
    await open(`${PAGE}?npc=448`);
    const banner = await screen.findByText(MAP_MESSAGES.npcLinkFailed);
    expect(banner).toBeTruthy();
    expect(screen.queryByText(WORLD_MAP_COPY.linkMissing)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.retry }));
    expect(loadNpcs).toHaveBeenCalledTimes(2);
    expect(await screen.findByTestId(T.card, HIDDEN)).toBeTruthy();
    expect(card().getByText("Hogger")).toBeTruthy();
    expect(screen.queryByText(MAP_MESSAGES.npcLinkFailed)).toBeNull();
  });

  it("opens a place link's map on the Map tab", async () => {
    await open(`${PAGE}?to=place:zone-${ELWYNN}`);
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
    expect(await screen.findByRole("header", { name: MAP_MESSAGES.mapTitle("Elwynn Forest") })).toBeTruthy();
    expect(screen.queryByText(WORLD_MAP_COPY.linkMissing)).toBeNull();
  });

  it("says when a link's place isn't on the map", async () => {
    await open(`${PAGE}?to=place:nowhere`);
    expect(screen.getByText(WORLD_MAP_COPY.linkMissing)).toBeTruthy();
  });

  it("says an ?npc= link's NPC isn't on the map once the NPC index has loaded without it", async () => {
    let release: () => void = () => undefined;
    const real = jest.requireActual<{ loadCreatures: typeof loadCreatures }>("@mygamingassistant/api-client/wow/worldMap/loadCreatures").loadCreatures;
    const raw = await real();
    loadNpcs.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(raw))));
    await open(`${PAGE}?npc=999999999`);
    expect(screen.getByText(MAP_MESSAGES.findingNpc)).toBeTruthy();
    expect(screen.queryByText(WORLD_MAP_COPY.linkMissing)).toBeNull();
    await act(async () => release());
    expect(await screen.findByText(WORLD_MAP_COPY.linkMissing)).toBeTruthy();
    expect(screen.queryByText(MAP_MESSAGES.findingNpc)).toBeNull();
    expect(screen.queryByTestId(T.card, HIDDEN)).toBeNull();
  });

  it("falls back to your own map for an ?m= that isn't a map", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?m=abc`);
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle("Elwynn Forest") })).toBeTruthy();
  });

  it("picks nothing for a ?poi= that isn't a place", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?m=${ELWYNN}&poi=bogus`);
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle("Elwynn Forest") })).toBeTruthy();
    expect(screen.queryByTestId(T.card, HIDDEN)).toBeNull();
  });

  it("opens on the List for a ?view= that isn't a tab", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?view=bogus`);
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabList }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it("shows a ?faction= link's faction without saving it, until one is picked", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?faction=${FACTION.horde}`);
    expect(screen.getByTestId(T.where)).toHaveAccessibleName(/Horde warlock/);
    expect(savedPlayer()?.faction).toBe(FACTION.alliance);
  });
});

describe("the map", () => {
  it("is one element named after its map and how many places it shows, with actions for the fingers' gestures", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?m=${ELWYNN}`);
    await layOut();
    const map = screen.getByRole("image", { name: /^Map: Elwynn Forest, \d+ places$/ });
    const names = (map.props.accessibilityActions as { name: string }[]).map((action) => action.name);
    expect(names).toEqual(expect.arrayContaining(["zoomIn", "zoomOut", "up"]));
    expect(screen.getByRole("button", { name: MAP_MESSAGES.zoomOut })).toBeDisabled();
    await fireEvent(map, "accessibilityAction", { nativeEvent: { actionName: "zoomIn" } });
    expect(screen.getByRole("button", { name: MAP_MESSAGES.zoomOut })).toBeEnabled();
    await fireEvent(map, "accessibilityAction", { nativeEvent: { actionName: "up" } });
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle("Eastern Kingdoms") })).toBeTruthy();
  });

  it("keeps a usable map at the largest text sizes: what's above it scrolls, the card is capped and scrolls, the zoom buttons stay on the map", async () => {
    // iOS's largest accessibility sizes are well past 2x.
    const dimensions = jest.spyOn(ReactNative, "useWindowDimensions").mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: 3 });
    try {
      savePlayer(GOLDSHIRE);
      await open(`${PAGE}?m=${ELWYNN}&poi=${poiNamed("Maximillian Crowe").id}`);
      await layOut();
      const HEADER_HEIGHT = 120;
      await fireEvent(screen.getByTestId(T.mapHeader, HIDDEN), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: HEADER_HEIGHT } } });
      const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id, HIDDEN).props.style) ?? {};
      // The where row and Find give way (and scroll) before the map goes under its least height; the tabs sit outside that scroll.
      expect(screen.getByTestId(T.chrome, HIDDEN).type).toBe("RCTScrollView");
      expect(style(T.chrome)).toEqual(expect.objectContaining({ flexGrow: 0, flexShrink: 1 }));
      expect(style(T.mapTab).minHeight).toBe(HEADER_HEIGHT + mapCanvasMinHeight(spacing));
      // The zoom buttons are clipped to the map, never drawn over Find.
      expect(style(T.mapArea).overflow).toBe("hidden");
      // The card takes at most its share of the map, and scrolls inside that.
      expect(style(T.card).maxHeight).toBe(mapCardMaxHeight(CANVAS_HEIGHT, 0, spacing));
      expect(within(screen.getByTestId(T.card, HIDDEN)).getByTestId(T.cardScroll, HIDDEN).type).toBe("RCTScrollView");
      // The map's name wraps instead of being cut short.
      expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle("Elwynn Forest") })).not.toHaveProp("numberOfLines");
      // At this size the map's name and the card's name each get the full width (their own row), so a word isn't broken.
      expect(style(T.mapHeaderRow).flexDirection).toBe("column");
      expect(style(T.cardHeading).flexDirection).toBe("column");
    } finally {
      dimensions.mockRestore();
    }
  });

  it("draws zone names larger with the phone's larger text, and fits fewer of them", async () => {
    const LARGE = 2;
    const dimensions = jest.spyOn(ReactNative, "useWindowDimensions").mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: LARGE });
    try {
      const easternKingdoms = [...data.maps.values()].find((each) => each.name === "Eastern Kingdoms");
      if (!easternKingdoms) throw new Error("no Eastern Kingdoms");
      await open(`${PAGE}?m=${easternKingdoms.id}`);
      await layOut();
      const drawn = screen.getAllByTestId(T.zoneLabel, HIDDEN);
      const frame = mapFrame(375, CANVAS_HEIGHT);
      expect(drawn).toHaveLength(placeZoneLabels(zoneLabels(data, easternKingdoms), frame.frameWidth / LARGE, frame.frameHeight / LARGE).length);
      // The outline keeps its width; the name is the larger size.
      const outlined = (drawn[0].children[0] as DrawnNode & { children: DrawnNode[] }).children[0] as unknown as { props: { font: { fontSize: number }; strokeWidth: number } };
      expect(outlined.props.font.fontSize / outlined.props.strokeWidth).toBeCloseTo((MAP_CANVAS.zoneNameSize * LARGE) / MAP_CANVAS.strokeWidth);
    } finally {
      dimensions.mockRestore();
    }
  });

  it("counts in its name only the places drawn on the map, not your results in other zones", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?m=${ELWYNN}`);
    await layOut();
    const singles = screen.queryAllByTestId(T.marker, HIDDEN).length;
    const clustered = screen
      .queryAllByTestId(T.cluster, HIDDEN)
      .reduce((sum, cluster) => sum + Number(textIn(cluster)), 0);
    expect(singles + clustered).toBeGreaterThan(0);
    expect(screen.getByRole("image", { name: MAP_MESSAGES.mapLabel("Elwynn Forest", singles + clustered) })).toBeTruthy();
  });

  it("opens a zone from Zones on this map", async () => {
    const easternKingdoms = [...data.maps.values()].find((map) => map.name === "Eastern Kingdoms");
    await open(`${PAGE}?m=${easternKingdoms?.id}`);
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.zones }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Elwynn Forest" }));
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle("Elwynn Forest") })).toBeTruthy();
  });

  it("switches layers on and off, and remembers them", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?m=${ELWYNN}`);
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.layers }));
    const sheet = within(await screen.findByTestId(T.layersSheet, HIDDEN));
    const first = sheet.getAllByRole("switch")[0];
    const was = first.props.accessibilityState?.checked === true;
    await fireEvent.press(first);
    expect(sheet.getAllByRole("switch")[0]).toHaveProp("accessibilityState", expect.objectContaining({ checked: !was }));
    expect(getWowPlatform().storage.read(MAP_LAYERS_STORAGE_KEY)).not.toBeNull();
  });

  it("shows the picture loading until it's in, on each map and again on a retry", async () => {
    const easternKingdoms = [...data.maps.values()].find((each) => each.name === "Eastern Kingdoms");
    await open(`${PAGE}?m=${easternKingdoms?.id}`);
    await layOut();
    const map = () => screen.getByRole("image", { name: /^Map: Eastern Kingdoms, \d+ places$/ });
    // A screen reader finds the load as its own busy progress indicator, beside the map.
    expect(screen.getByRole("progressbar", { name: MAP_MESSAGES.artLoading })).toBe(screen.getByTestId(T.artLoading, HIDDEN));
    expect(map()).toHaveProp("accessibilityState", expect.objectContaining({ busy: true }));
    await fireEvent(screen.getByTestId(T.art, HIDDEN), "load", { nativeEvent: {} });
    expect(screen.queryByTestId(T.artLoading, HIDDEN)).toBeNull();
    expect(map()).toHaveProp("accessibilityState", expect.objectContaining({ busy: false }));
    // Another map's picture is a load of its own.
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.zones }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Elwynn Forest" }));
    expect(screen.getByTestId(T.artLoading, HIDDEN)).toBeTruthy();
    await fireEvent(screen.getByTestId(T.art, HIDDEN), "error", { nativeEvent: { error: "offline" } });
    expect(screen.queryByTestId(T.artLoading, HIDDEN)).toBeNull();
    await fireEvent.press(within(screen.getByTestId(T.artFailed, HIDDEN)).getByRole("button", { name: MAP_MESSAGES.retry }));
    expect(screen.getByTestId(T.artLoading, HIDDEN)).toBeTruthy();
  });

  it("shows the coordinate grid when the picture doesn't load, with a retry", async () => {
    await open(`${PAGE}?m=${ELWYNN}`);
    await layOut();
    await fireEvent(screen.getByTestId(T.art, HIDDEN), "error", { nativeEvent: { error: "offline" } });
    expect(screen.getByTestId(T.artFailed, HIDDEN)).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId(T.artFailed, HIDDEN)).getByRole("button", { name: MAP_MESSAGES.retry }));
    expect(screen.queryByTestId(T.artFailed, HIDDEN)).toBeNull();
    expect(screen.getByTestId(T.art, HIDDEN)).toBeTruthy();
  });

  it("lets go of the picked place, then leaves, on Back", async () => {
    savePlayer(GOLDSHIRE);
    await renderApp("/wow-forever");
    await act(async () => router.push(PAGE));
    await screen.findByTestId(T.where, HIDDEN);
    await fireEvent.press(screen.getAllByRole("button", { name: MAP_MESSAGES.showOnMapLabel("Maximillian Crowe") })[0]);
    expect(screen.getByTestId(T.card, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByTestId(T.card, HIDDEN)).toBeNull();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("leaves on Back from the List tab, even with a place picked", async () => {
    savePlayer(GOLDSHIRE);
    await renderApp("/wow-forever");
    await act(async () => router.push(PAGE));
    await screen.findByTestId(T.where, HIDDEN);
    await fireEvent.press(screen.getAllByRole("button", { name: MAP_MESSAGES.showOnMapLabel("Maximillian Crowe") })[0]);
    await tab(MAP_MESSAGES.tabList);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("lets go of the pick on Back to list, so the next Back leaves", async () => {
    savePlayer(GOLDSHIRE);
    await renderApp("/wow-forever");
    await act(async () => router.push(PAGE));
    await screen.findByTestId(T.where, HIDDEN);
    await fireEvent.press(screen.getAllByRole("button", { name: MAP_MESSAGES.showOnMapLabel("Maximillian Crowe") })[0]);
    await fireEvent.press(card().getByRole("button", { name: MAP_MESSAGES.backToList }));
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ poi: expect.anything() }));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("closes what's typed on Back, then leaves", async () => {
    savePlayer(GOLDSHIRE);
    await renderApp("/wow-forever");
    await act(async () => router.push(PAGE));
    await screen.findByTestId(T.where, HIDDEN);
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "Hogger");
    expect(screen.getByTestId(T.searchResults, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByTestId(T.searchResults, HIDDEN)).toBeNull();
    expect(screen.getByLabelText(MAP_MESSAGES.searchLabel)).toHaveDisplayValue("");
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("clears the matches shown on the map on Back, then leaves", async () => {
    savePlayer(GOLDSHIRE);
    await renderApp("/wow-forever");
    await act(async () => router.push(PAGE));
    await screen.findByTestId(T.where, HIDDEN);
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "warlock trainer");
    await fireEvent.press(screen.getByRole("button", { name: /^Show all \d+ on the map$/ }));
    expect(screen.getByLabelText(MAP_MESSAGES.searchLabel)).toHaveDisplayValue("warlock trainer");
    await act(async () => router.back());
    expect(screen.getByLabelText(MAP_MESSAGES.searchLabel)).toHaveDisplayValue("");
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("lets go of a ?npc= link's pick on Back when the app was opened on it, then leaves", async () => {
    await open(`${PAGE}?npc=${poiNamed("Maximillian Crowe").npcId}`);
    expect(await screen.findByTestId(T.card, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByTestId(T.card, HIDDEN)).toBeNull();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("goes where any other navigation sends it at once, with a place picked or a search shown", async () => {
    savePlayer(GOLDSHIRE);
    await renderApp("/wow-forever");
    await act(async () => router.push(PAGE));
    await screen.findByTestId(T.where, HIDDEN);
    await fireEvent.changeText(screen.getByLabelText(MAP_MESSAGES.searchLabel), "warlock trainer");
    await fireEvent.press(screen.getByRole("button", { name: /^Show all \d+ on the map$/ }));
    await act(async () => router.dismissTo("/wow-forever"));
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever");
  });

  it("pans by the fingers' middle point, so a pinch doesn't drag the map on Android", async () => {
    await open(`${PAGE}?m=${ELWYNN}`);
    const pan = getByGestureTestId(MAP_GESTURE_IDS.pan);
    // `averageTouches` is passed to the native handler as `avgTouches`.
    expect("config" in pan ? pan.config : null).toEqual(expect.objectContaining({ avgTouches: true }));
  });

  it("pans and pinches on the UI thread, not through JavaScript", async () => {
    await open(`${PAGE}?m=${ELWYNN}`);
    for (const id of [MAP_GESTURE_IDS.pan, MAP_GESTURE_IDS.pinch]) {
      const gestureOf = getByGestureTestId(id);
      expect("config" in gestureOf ? gestureOf.config : null).not.toEqual(expect.objectContaining({ runOnJS: true }));
    }
  });

  it("opens the zone under a tap on a continent", async () => {
    const easternKingdoms = [...data.maps.values()].find((map) => map.name === "Eastern Kingdoms");
    const elwynn = data.zoneById.get(ELWYNN);
    if (!easternKingdoms || !elwynn) throw new Error("no map");
    // With every layer off, so this spot is bare ground (a pin within reach of a tap wins over the ground under it).
    writeStored(MAP_LAYERS_STORAGE_KEY, { layers: Object.fromEntries(Object.keys(DEFAULT_MAP_LAYERS).map((id) => [id, false])), levelFit: false });
    await open(`${PAGE}?m=${easternKingdoms.id}`);
    await layOut();
    const at = worldToMap(easternKingdoms, zoneToWorld(elwynn, 60, 40));
    if (!at) throw new Error("not on the map");
    await gesture(MAP_GESTURE_IDS.tap, onScreen(at.x, at.y));
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle("Elwynn Forest") })).toBeTruthy();
  });

  it("opens the zone a cluster's pins share from a tap on it on a continent, with the default layers on", async () => {
    const easternKingdoms = [...data.maps.values()].find((map) => map.name === "Eastern Kingdoms");
    if (!easternKingdoms) throw new Error("no map");
    savePlayer();
    const pins = defaultLayerPins(data, easternKingdoms, mapFrame(375, 500), { faction: FACTION.alliance, classId: "warlock", level: 10 });
    const cluster = pins.find((pin) => pin.members.length > 1 && clusterFit(data, easternKingdoms, pin.members).mapId !== easternKingdoms.id);
    if (!cluster) throw new Error("no cluster within one zone");
    const zone = data.maps.get(clusterFit(data, easternKingdoms, cluster.members).mapId);
    await open(`${PAGE}?m=${easternKingdoms.id}`);
    await layOut();
    await gesture(MAP_GESTURE_IDS.tap, onScreen((cluster.px / MAP_W) * 100, (cluster.py / MAP_H) * 100));
    expect(screen.getByRole("header", { name: MAP_MESSAGES.mapTitle(zone?.name ?? "") })).toBeTruthy();
  });

  it("brings a pin tapped on the map already showing into the middle of what's above its card", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?m=${ELWYNN}`);
    await layOut();
    // The lowest single pin on the map: left in the canvas's middle, the card would cover it.
    const lowest = screen
      .getAllByTestId(T.marker, HIDDEN)
      .map((marker) => marker.props as { cx: number; cy: number })
      .reduce((low, pin) => (pin.cy > low.cy ? pin : low));
    await gesture(MAP_GESTURE_IDS.tap, onScreen((lowest.cx / MAP_W) * 100, (lowest.cy / MAP_H) * 100));
    expect(screen.getByTestId(T.card, HIDDEN)).toBeTruthy();
    await measureCard();
    // In the middle of what's above the card (the card sits a small gap above the bottom): a long press there is on it.
    const picked = card().getByText(/^\d+\.\d, \d+\.\d$/).props.children as string;
    await gesture(MAP_GESTURE_IDS.longPress, { x: 375 / 2, y: (CANVAS_HEIGHT - CARD_HEIGHT - spacing.sm) / 2 });
    const [x, y] = picked.split(", ");
    expect(await screen.findByText(MAP_MESSAGES.pressTitle(x, y))).toBeTruthy();
  });

  it("keeps the zoom buttons above the picked place's card, however tall it is drawn", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.press(screen.getAllByRole("button", { name: MAP_MESSAGES.showOnMapLabel("Maximillian Crowe") })[0]);
    await measureCard();
    const buttons = screen.getByTestId(T.zoomButtons, HIDDEN);
    expect(StyleSheet.flatten(buttons.props.style).bottom).toBeGreaterThan(212);
    await fireEvent.press(card().getByRole("button", { name: MAP_MESSAGES.clearSelection("Maximillian Crowe") }));
    expect(StyleSheet.flatten(screen.getByTestId(T.zoomButtons, HIDDEN).props.style).bottom).toBeLessThan(212);
  });

  it("lets go of the picked place on a tap on empty ground", async () => {
    savePlayer(GOLDSHIRE);
    await open();
    await fireEvent.press(screen.getAllByRole("button", { name: MAP_MESSAGES.showOnMapLabel("Maximillian Crowe") })[0]);
    await layOut();
    await gesture(MAP_GESTURE_IDS.tap, { x: 40, y: 400 });
    expect(screen.queryByTestId(T.card, HIDDEN)).toBeNull();
  });

  it("puts the keyboard away on a tap on the map", async () => {
    await open(`${PAGE}?m=${ELWYNN}`);
    await layOut();
    await gesture(MAP_GESTURE_IDS.tap, onScreen(25, 25));
    expect(dismissKeyboard).toHaveBeenCalled();
  });

  it("never sets your spot from a tap, but a long press on your zone offers I'm here, and saves it", async () => {
    savePlayer({ zoneId: ELWYNN });
    await open(`${PAGE}?m=${ELWYNN}`);
    await layOut();
    await gesture(MAP_GESTURE_IDS.tap, onScreen(25, 25));
    expect(savedPlayer()?.position).toBeNull();
    await gesture(MAP_GESTURE_IDS.longPress, onScreen(25, 25));
    const sheet = within(await screen.findByTestId(T.pressSheet, HIDDEN));
    await fireEvent.press(sheet.getByRole("button", { name: MAP_MESSAGES.imHere("25.0", "25.0") }));
    expect(savedPlayer()?.position).toEqual({ x: expect.closeTo(25, 1), y: expect.closeTo(25, 1) });
    expect(announce).toHaveBeenCalledWith(MAP_MESSAGES.positionSaved(MAP_MESSAGES.positionAt("Elwynn Forest", "25.0", "25.0")));
  });

  it("asks first before a long press on another zone moves you there", async () => {
    savePlayer(GOLDSHIRE);
    const westfall = [...data.maps.values()].find((map) => map.name === "Westfall");
    await open(`${PAGE}?m=${westfall?.id}`);
    await layOut();
    await gesture(MAP_GESTURE_IDS.longPress, onScreen(50, 50));
    const sheet = within(await screen.findByTestId(T.pressSheet, HIDDEN));
    await fireEvent.press(sheet.getByRole("button", { name: MAP_MESSAGES.imHere("50.0", "50.0") }));
    expect(sheet.getByText(WORLD_MAP_COPY.positionQuestion("Westfall", "50.0", "50.0"))).toBeTruthy();
    expect(savedPlayer()?.zoneId).toBe(ELWYNN);
    await fireEvent.press(sheet.getByRole("button", { name: WORLD_MAP_COPY.setPositionHere }));
    expect(savedPlayer()?.zoneId).toBe(westfall?.id);
  });

  it("closes the long-press sheet on Cancel, leaving your spot where it was", async () => {
    savePlayer(GOLDSHIRE);
    const westfall = [...data.maps.values()].find((map) => map.name === "Westfall");
    await open(`${PAGE}?m=${westfall?.id}`);
    await layOut();
    await gesture(MAP_GESTURE_IDS.longPress, onScreen(50, 50));
    const sheet = within(await screen.findByTestId(T.pressSheet, HIDDEN));
    await fireEvent.press(sheet.getByRole("button", { name: MAP_MESSAGES.imHere("50.0", "50.0") }));
    await fireEvent.press(sheet.getByRole("button", { name: WORLD_MAP_COPY.cancel }));
    expect(screen.queryByRole("button", { name: MAP_MESSAGES.imHere("50.0", "50.0") })).toBeNull();
    expect(screen.queryByText(WORLD_MAP_COPY.positionQuestion("Westfall", "50.0", "50.0"))).toBeNull();
    expect(savedPlayer()?.zoneId).toBe(ELWYNN);
  });

  it("zooms in with a double tap and the buttons, and Fit shows the whole map again", async () => {
    await open(`${PAGE}?m=${ELWYNN}`);
    await layOut();
    await gesture(MAP_GESTURE_IDS.doubleTap, onScreen(50, 50));
    expect(screen.getByRole("button", { name: MAP_MESSAGES.fitLabel })).toBeEnabled();
    await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.fitLabel }));
    expect(screen.getByRole("button", { name: MAP_MESSAGES.fitLabel })).toBeDisabled();
    for (let i = 0; i < 4; i += 1) await fireEvent.press(screen.getByRole("button", { name: MAP_MESSAGES.zoomIn }));
    expect(screen.getByRole("button", { name: MAP_MESSAGES.zoomIn })).toBeDisabled();
  });
});
