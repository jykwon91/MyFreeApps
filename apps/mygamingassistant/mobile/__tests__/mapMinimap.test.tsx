import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, processColor, SectionList } from "react-native";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { FOCUSED_ROW_VIEW_POSITION } from "../src/constants/mapBoardLayout";
import { MINIMAP_COLORS, MINIMAP_GESTURE_IDS, MINIMAP_TEST_IDS } from "../src/constants/minimap";
import { store } from "../src/lib/store";
import { minimapFrame } from "../src/utils/minimapFrame";
import { pictureToScreen } from "../src/utils/worldMapScreen";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { GAMES, MAPS } from "../test-support/gameFixtures";
import { A_SITE, BOTH_ENDS, DENSITY, MIRAGE_WITH_OUTLINES, NEIGHBOUR, PLACED_LINEUPS, STAND_ONLY, TARGET_ONLY } from "../test-support/minimapFixtures";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const ok = (data: unknown) => () => ({ status: 200, data });
const CANVAS = { width: 360, height: 500 };
const frame = minimapFrame(CANVAS.width, CANVAS.height);

const API = {
  "GET /games": ok(GAMES),
  "GET /games/cs2/maps": ok(MAPS),
  "GET /games/cs2/maps/mirage": ok(MIRAGE_WITH_OUTLINES),
  "GET /games/cs2/maps/mirage/zone-density": ok(DENSITY),
  "GET /lineups": ok(PLACED_LINEUPS),
  [`GET /lineups/${BOTH_ENDS.id}`]: ok(BOTH_ENDS),
  [`GET /lineups/${NEIGHBOUR.id}`]: ok(NEIGHBOUR),
};

let app: Awaited<ReturnType<typeof renderApp>>;

/** Where a picture point is on the canvas, with the whole picture showing. */
const at = (x: number, y: number) => pictureToScreen(frame, FULL_VIEW, x, y);
const tapAt = (point: { x: number; y: number }) => act(async () => fireGestureHandler(getByGestureTestId(MINIMAP_GESTURE_IDS.tap), [point, point]));

async function openMinimap(url = "/cs2/mirage"): Promise<void> {
  app = await renderApp(url);
  await fireEvent.press(await screen.findByRole("imagebutton", { name: "Mirage minimap" }));
  await fireEvent(await screen.findByTestId(MINIMAP_TEST_IDS.canvas), "layout", { nativeEvent: { layout: { x: 0, y: 0, ...CANVAS } } });
}

const pin = (lineupId: string, kind: "stand" | "target") => screen.queryByTestId(`minimap-pin-${lineupId}:${kind}`);

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
  // Android tells a sheet it has closed as soon as it has; iOS does so from the system's dismiss, which a test can't send.
  jest.replaceProperty(Platform, "OS", "android");
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("the full-screen minimap's pins", () => {
  it("show both ends of each lineup, as the website does by default", async () => {
    serve(API);
    await openMinimap();
    await waitFor(() => expect(pin(BOTH_ENDS.id, "stand")).toBeTruthy());
    expect(pin(BOTH_ENDS.id, "target")).toBeTruthy();
    expect(pin(TARGET_ONLY.id, "target")).toBeTruthy();
    expect(pin(STAND_ONLY.id, "stand")).toBeTruthy();
    expect(pin(TARGET_ONLY.id, "stand")).toBeNull();
  });

  it("show only where you stand, only where it lands, or nothing, from the pin switch, which the address keeps", async () => {
    serve(API);
    await openMinimap();
    await waitFor(() => expect(pin(BOTH_ENDS.id, "stand")).toBeTruthy());
    await fireEvent.press(screen.getByRole("radio", { name: "Stand" }));
    await waitFor(() => expect(pin(BOTH_ENDS.id, "target")).toBeNull());
    expect(pin(BOTH_ENDS.id, "stand")).toBeTruthy();
    expect(app.getSearchParams().pins).toBe("stand");
    await fireEvent.press(screen.getByRole("radio", { name: "Target" }));
    await waitFor(() => expect(pin(BOTH_ENDS.id, "stand")).toBeNull());
    expect(pin(TARGET_ONLY.id, "target")).toBeTruthy();
    expect(app.getSearchParams().pins).toBe("target");
    await fireEvent.press(screen.getByRole("radio", { name: "Off" }));
    await waitFor(() => expect(pin(BOTH_ENDS.id, "target")).toBeNull());
    expect(pin(STAND_ONLY.id, "stand")).toBeNull();
    expect(app.getSearchParams().pins).toBe("off");
  });

  it("open with the mode a link names", async () => {
    serve(API);
    await openMinimap("/cs2/mirage?pins=off");
    expect(await screen.findByRole("radio", { name: "Off", checked: true })).toBeTruthy();
    expect(pin(BOTH_ENDS.id, "stand")).toBeNull();
  });

  it("open that lineup when tapped, after the map has closed", async () => {
    serve(API);
    await openMinimap();
    await waitFor(() => expect(pin(BOTH_ENDS.id, "target")).toBeTruthy());
    await tapAt(at(0.7, 0.2));
    await waitFor(() => expect(app.getPathname()).toBe(`/lineups/${BOTH_ENDS.id}`));
  });

  it("do nothing for a tap beyond their reach", async () => {
    serve(API);
    await openMinimap();
    await waitFor(() => expect(pin(BOTH_ENDS.id, "target")).toBeTruthy());
    const target = at(0.7, 0.2);
    await tapAt({ x: target.x, y: target.y + 30 });
    expect(app.getPathname()).toBe("/cs2/mirage");
  });

  it("gather into a numbered badge where they are too close to touch apart, which lists the lineups", async () => {
    serve({ ...API, "GET /lineups": ok([BOTH_ENDS, NEIGHBOUR]) });
    await openMinimap();
    await waitFor(() => expect(screen.queryByTestId(`minimap-cluster-${BOTH_ENDS.id}:stand`)).toBeTruthy());
    expect(pin(BOTH_ENDS.id, "stand")).toBeNull();
    await tapAt(at(0.2, 0.8));
    expect(await screen.findByText("2 lineups at this spot")).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId(MINIMAP_TEST_IDS.clusterList)).getAllByRole("button", { name: "A Site from Ramp, Smoke" })[0]);
    await waitFor(() => expect(app.getPathname()).toMatch(/^\/lineups\//));
  });

  it("close the badge's list from its close button, and from a tap on bare ground", async () => {
    serve({ ...API, "GET /lineups": ok([BOTH_ENDS, NEIGHBOUR]) });
    await openMinimap();
    await waitFor(() => expect(screen.queryByTestId(`minimap-cluster-${BOTH_ENDS.id}:stand`)).toBeTruthy());
    await tapAt(at(0.2, 0.8));
    await fireEvent.press(await screen.findByRole("button", { name: "Close the list" }));
    expect(screen.queryByTestId(MINIMAP_TEST_IDS.clusterList)).toBeNull();
    await tapAt(at(0.2, 0.8));
    expect(await screen.findByTestId(MINIMAP_TEST_IDS.clusterList)).toBeTruthy();
    await tapAt(at(0.5, 0.5));
    expect(screen.queryByTestId(MINIMAP_TEST_IDS.clusterList)).toBeNull();
  });

  it("mark the lineup the board was opened on", async () => {
    serve(API);
    await openMinimap(`/cs2/mirage?lineup=${BOTH_ENDS.id}`);
    await waitFor(() => expect(pin(BOTH_ENDS.id, "stand")).toBeTruthy());
    expect(screen.getByTestId(`minimap-pin-${BOTH_ENDS.id}:stand`).props.stroke).toEqual({ type: 0, payload: processColor(MINIMAP_COLORS.highlight) });
    expect(screen.getByTestId(`minimap-pin-${STAND_ONLY.id}:stand`).props.stroke).toEqual({ type: 0, payload: processColor(MINIMAP_COLORS.pinStroke) });
  });
});

describe("the full-screen minimap's zones", () => {
  it("narrow the board to the zone tapped, and let go of it when tapped again", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => undefined);
    serve(API);
    await openMinimap();
    await waitFor(() => expect(screen.getByTestId(`minimap-zone-${A_SITE.slug}`)).toBeTruthy());
    await tapAt(at(0.85, 0.85 - 0.7));
    await waitFor(() => expect(app.getSearchParams().zone).toBe(A_SITE.slug));
    expect(await screen.findByText("Showing only A Site. Tap it again to show every area.")).toBeTruthy();
    expect(announce).toHaveBeenCalledWith("Showing only A Site. Tap it again to show every area.", { queue: true });
    await tapAt(at(0.85, 0.15));
    await waitFor(() => expect(app.getSearchParams().zone).toBeUndefined());
  });

  it("are shaded where the zone has lineups, and told apart when they have none", async () => {
    serve(API);
    await openMinimap();
    const withLineups = await screen.findByTestId(`minimap-zone-${A_SITE.slug}`);
    const without = await screen.findByTestId("minimap-zone-b-site");
    await waitFor(() => expect(withLineups.props.fill).not.toEqual(without.props.fill));
  });

  it("ask for the counts with the side and utility the board is narrowed to", async () => {
    const sent = serve(API);
    await openMinimap("/cs2/mirage?side=side_b&util=flash");
    await waitFor(() => expect(sent.some((request) => request.route === "GET /games/cs2/maps/mirage/zone-density")).toBe(true));
    const request = sent.find((each) => each.route === "GET /games/cs2/maps/mirage/zone-density");
    expect(request?.params).toMatchObject({ side: "side_b", util: "flash" });
  });

  it("say when the counts didn't load, and ask again from the banner", async () => {
    let fail = true;
    const sent = serve({ ...API, "GET /games/cs2/maps/mirage/zone-density": () => (fail ? { status: 500, data: {} } : { status: 200, data: DENSITY }) });
    await openMinimap();
    expect(await screen.findByText("Couldn't load how many lineups each area has.")).toBeTruthy();
    const before = sent.filter((request) => request.route === "GET /games/cs2/maps/mirage/zone-density").length;
    fail = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText("Couldn't load how many lineups each area has.")).toBeNull());
    expect(sent.filter((request) => request.route === "GET /games/cs2/maps/mirage/zone-density").length).toBeGreaterThan(before);
  });
});

describe("the full-screen minimap when its picture didn't load", () => {
  it("offers the zones as a list that narrows the board, and its own retry", async () => {
    const sent = serve(API);
    await openMinimap();
    const before = sent.filter((request) => request.route === "GET /games/cs2/maps/mirage").length;
    await fireEvent(await screen.findByTestId(MINIMAP_TEST_IDS.image), "error", { nativeEvent: { error: "offline" } });
    expect(await screen.findByTestId(MINIMAP_TEST_IDS.zoneList)).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "A Site, 2" }));
    await waitFor(() => expect(app.getSearchParams().zone).toBe(A_SITE.slug));
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(sent.filter((request) => request.route === "GET /games/cs2/maps/mirage").length).toBeGreaterThan(before));
    expect(await screen.findByTestId(MINIMAP_TEST_IDS.canvas)).toBeTruthy();
  });
});

describe("a lineup's own screen", () => {
  it("links its game and map to that map's board, with the lineup in view", async () => {
    serve(API);
    app = await renderApp(`/lineups/${BOTH_ENDS.id}`);
    await fireEvent.press(await screen.findByRole("link", { name: "Counter-Strike 2 · Mirage" }));
    await waitFor(() => expect(app.getPathname()).toBe("/cs2/mirage"));
    expect(app.getSearchParams().lineup).toBe(BOTH_ENDS.id);
    expect(await screen.findByRole("button", { name: /^A Site from Ramp/, selected: true })).toBeTruthy();
  });
});

describe("the board opened on a lineup", () => {
  it("scrolls that row into view once the list has its rows, and only once", async () => {
    serve(API);
    const scrollToLocation = jest.spyOn(SectionList.prototype, "scrollToLocation").mockImplementation(() => undefined);
    app = await renderApp(`/cs2/mirage?lineup=${STAND_ONLY.id}`);
    const rows = await screen.findAllByRole("button", { name: /^A Site from Ramp/ });
    const index = rows.findIndex((row) => row.props.accessibilityState?.selected === true);
    expect(index).toBeGreaterThanOrEqual(0);
    const list = screen.getByTestId("map-board");
    await fireEvent(list, "contentSizeChange", 360, 900);
    await fireEvent(list, "contentSizeChange", 360, 1200);
    expect(scrollToLocation).toHaveBeenCalledTimes(1);
    expect(scrollToLocation).toHaveBeenCalledWith({ sectionIndex: 0, itemIndex: index, viewPosition: FOCUSED_ROW_VIEW_POSITION, animated: false });
  });

  it("leaves the list where it is when the lineup isn't on the board", async () => {
    serve(API);
    const scrollToLocation = jest.spyOn(SectionList.prototype, "scrollToLocation").mockImplementation(() => undefined);
    app = await renderApp("/cs2/mirage?lineup=7c1f0a52-62f4-4f0c-9c0f-6a1d2f6d3aff");
    await screen.findAllByRole("button", { name: /^A Site from Ramp/ });
    await fireEvent(screen.getByTestId("map-board"), "contentSizeChange", 360, 900);
    expect(scrollToLocation).not.toHaveBeenCalled();
  });
});
