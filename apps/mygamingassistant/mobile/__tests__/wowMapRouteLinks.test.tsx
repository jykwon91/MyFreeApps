import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { PLAYER_SETTINGS_STORAGE_KEY, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { resetLoadedWalkGraphs } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { DIRECTIONS_MESSAGES, DIRECTIONS_STEP_PARAM, DIRECTIONS_TEST_IDS, DIRECTIONS_VIEW_PARAM } from "../src/constants/wowDirections";
import { MAP_ANNOUNCE_DELAY_MS, MAP_MESSAGES, MAP_TEST_IDS } from "../src/constants/wowMap";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { spyOnWalkGraph, walkFile } from "../test-support/wowWalkFiles";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/map";
const HIDDEN = { includeHiddenElements: true };
const ELWYNN = 1429;
const STORMWIND = "place:zone-1453";
const DARNASSUS = "place:zone-1457";
const ZEPHRAS_ISLE = "place:zone-2521";
const D = DIRECTIONS_TEST_IDS;
const T = MAP_TEST_IDS;
const GOLDSHIRE: Partial<PlayerSettings> = { zoneId: ELWYNN, position: { x: 42, y: 65 } };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const announceQueued = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const walkGraph = spyOnWalkGraph();
const settle = () => act(async () => jest.advanceTimersByTimeAsync(MAP_ANNOUNCE_DELAY_MS));
const ROUTE_WORDS = [DIRECTIONS_COPY.routeReady(1).split(":")[0], DIRECTIONS_COPY.noRoute("", "", "").split(" from")[0]];
const routeAnnounced = (text: string) => ROUTE_WORDS.some((words) => text.startsWith(words));
const said = () => [...announce.mock.calls, ...announceQueued.mock.calls].map(([text]) => String(text)).filter(routeAnnounced);
const linkTo = (to: string, extra = "") => `${PAGE}?to=${encodeURIComponent(to)}&dir=1${extra}`;

function savePlayer(patch: Partial<PlayerSettings> = {}) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", zoneId: null, level: 10, position: null, characterSlug: null, ...patch });
}
async function open(path: string) {
  await renderApp(path);
  await screen.findByTestId(T.screen, HIDDEN);
}

beforeEach(() => {
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  resetLoadedWalkGraphs();
  announce.mockClear();
  announceQueued.mockClear();
  walkGraph.mockReset();
  walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
  serve({ "GET /wow/map-captures": () => ({ status: 200, data: { captures: [] } }) });
});

describe("a Route there link", () => {
  it("opens Directions to its destination, from Your location when a spot is saved", async () => {
    savePlayer(GOLDSHIRE);
    await open(linkTo(STORMWIND));
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    expect(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabSteps, selected: true })).toBeTruthy();
    expect(screen.getByTestId(D.from)).toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
    expect(screen.getByTestId(D.to)).toHaveDisplayValue("Stormwind City");
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
    expect(screen.queryByLabelText(MAP_MESSAGES.searchLabel)).toBeNull();
  });

  it("opens Directions with To set and From left empty when no spot is saved", async () => {
    savePlayer();
    await open(linkTo(STORMWIND));
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    expect(screen.getByTestId(D.to)).toHaveDisplayValue("Stormwind City");
    expect(screen.getByTestId(D.from)).toHaveDisplayValue("");
    expect(screen.getByText(DIRECTIONS_COPY.needStart)).toBeTruthy();
    expect(screen.queryByTestId(D.steps, HIDDEN)).toBeNull();
    expect(walkGraph).not.toHaveBeenCalled();
  });

  it("takes the start the link names over the saved spot", async () => {
    savePlayer(GOLDSHIRE);
    await open(linkTo(DARNASSUS, `&from=${encodeURIComponent("pt:1453,50,50")}`));
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(D.from)).not.toHaveDisplayValue(DIRECTIONS_COPY.yourLocation);
    expect(screen.getByTestId(D.to)).toHaveDisplayValue("Darnassus");
  });

  it("says nothing of the route on opening, and leaves a link's NPC unpicked", async () => {
    savePlayer(GOLDSHIRE);
    await open(linkTo("npc:906"));
    await screen.findByTestId(D.steps, HIDDEN);
    await settle();
    expect(said()).toEqual([]);
    expect(screen).toHaveSearchParams(expect.not.objectContaining({ poi: expect.anything() }));
    expect(screen.queryByText(MAP_MESSAGES.findingNpc)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    expect(screen.queryByTestId(T.card, HIDDEN)).toBeNull();
    expect(screen).toHaveSearchParams(expect.not.objectContaining({ poi: expect.anything() }));
  });

  it("shows the same no-route words as Directions opened in the app when nothing connects the ends", async () => {
    savePlayer(GOLDSHIRE);
    await open(linkTo(ZEPHRAS_ISLE));
    expect(await screen.findByText(DIRECTIONS_COPY.noRoute(DIRECTIONS_COPY.yourLocation, "Zephras Isle", "Alliance"))).toBeTruthy();
  });

  it("says the walking routes didn't load, with a Retry that brings the steps", async () => {
    savePlayer(GOLDSHIRE);
    walkGraph.mockRejectedValueOnce(new Error("offline"));
    await open(linkTo(STORMWIND));
    expect(await screen.findByText(DIRECTIONS_COPY.walkLoadFailed)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.retry }));
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
  });

  it("goes back to the map on Close, with the destination and nothing picked", async () => {
    savePlayer(GOLDSHIRE);
    await open(linkTo(STORMWIND));
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent.press(screen.getByRole("button", { name: DIRECTIONS_COPY.closeLabel }));
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap })).toBeTruthy();
    expect(screen.queryByTestId(T.card, HIDDEN)).toBeNull();
  });
});

describe("a plain link to a place", () => {
  it("stays on the map, and downloads no walking routes", async () => {
    savePlayer(GOLDSHIRE);
    await open(`${PAGE}?to=${encodeURIComponent(STORMWIND)}`);
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
    expect(screen.getByRole("tab", { name: MAP_MESSAGES.tabMap }).props.accessibilityState).toMatchObject({ selected: true });
    expect(await screen.findByRole("header", { name: MAP_MESSAGES.mapTitle("Stormwind City") })).toBeTruthy();
    expect(screen.queryByText(WORLD_MAP_COPY.linkMissing)).toBeNull();
    expect(walkGraph).not.toHaveBeenCalled();
  });
});

describe("a link opened while Directions is already open", () => {
  it("opens the new route from its start on the steps, with none of the old route's view or step", async () => {
    savePlayer(GOLDSHIRE);
    await open(linkTo(STORMWIND, `&${DIRECTIONS_VIEW_PARAM}=map&${DIRECTIONS_STEP_PARAM}=1`));
    expect(await screen.findByRole("tab", { name: DIRECTIONS_MESSAGES.tabMap, selected: true })).toBeTruthy();
    await act(async () => router.push(linkTo(DARNASSUS)));
    expect(await screen.findByDisplayValue("Darnassus")).toBeTruthy();
    expect(screen.getByRole("tab", { name: DIRECTIONS_MESSAGES.tabSteps, selected: true })).toBeTruthy();
    expect(screen).toHaveSearchParams(expect.objectContaining({ to: DARNASSUS, dir: "1" }));
    expect(screen).toHaveSearchParams(expect.not.objectContaining({ [DIRECTIONS_STEP_PARAM]: expect.anything() }));
    expect(screen).toHaveSearchParams(expect.not.objectContaining({ [DIRECTIONS_VIEW_PARAM]: expect.anything() }));
    expect(await screen.findByTestId(D.steps, HIDDEN)).toBeTruthy();
  });

  it("lets go of the step picked on the old route when a link changes the destination in place", async () => {
    savePlayer(GOLDSHIRE);
    await open(linkTo(STORMWIND));
    await screen.findByTestId(D.steps, HIDDEN);
    await fireEvent.press(screen.getAllByRole("button", { name: DIRECTIONS_MESSAGES.showStepOnMapLabel(1, DIRECTIONS_COPY.showOnMap) })[0]);
    expect(await screen.findByText(new RegExp(`^Step 1 of `))).toBeTruthy();
    await act(async () => router.setParams({ to: DARNASSUS }));
    expect(await screen.findByText(DIRECTIONS_MESSAGES.routeEnds(DIRECTIONS_COPY.yourLocation, "Darnassus"))).toBeTruthy();
    await waitFor(() => expect(screen).toHaveSearchParams(expect.not.objectContaining({ [DIRECTIONS_STEP_PARAM]: expect.anything() })));
    expect(screen.queryByText(/^Step 1 of /)).toBeNull();
  });
});
