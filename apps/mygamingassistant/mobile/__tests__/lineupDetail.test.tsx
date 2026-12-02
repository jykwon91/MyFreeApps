import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { store } from "../src/lib/store";
import { agentRead, makeLineup, utilityTypeRead, zoneRead } from "@mygamingassistant/api-client/testSupport/lineupFixtures";
import { GAMES, LINEUP_IDS, MAPS } from "../test-support/gameFixtures";
import { renderApp } from "../test-support/renderApp";
import { propValues } from "../test-support/renderedProps";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const ok = (data: unknown) => () => ({ status: 200, data });
const STAND_CLIP = "https://clips.example/stand.mp4";
const THROW_CLIP = "https://clips.example/throw.mp4";
const LANDING_CLIP = "https://clips.example/landing.mp4";

const THROWN = makeLineup({
  id: LINEUP_IDS[0],
  game_id: "00000000-0000-4000-8000-0000000000c2",
  map_id: "00000000-0000-4000-8000-0000000000e1",
  title: "Pop it just before the push",
  side: "side_b",
  notes: "Stand on the box.\nAim at the antenna.",
  technique: "Jumpthrow + LMB",
  setup_seconds: 12,
  stand_screenshot_url: "https://img.example/stand.webp",
  aim_screenshot_url: "https://img.example/aim.webp",
  landing_screenshot_url: "https://img.example/landing.webp",
  stand_clip_url: STAND_CLIP,
  clip_url: THROW_CLIP,
  landing_clip_url: LANDING_CLIP,
  target_zone: zoneRead("Window"),
  stand_zone: zoneRead("Sniper Nest"),
  utility_type: utilityTypeRead("smoke", { name: "Smoke Grenade" }),
});

const PLACED = makeLineup({
  id: LINEUP_IDS[1],
  game_id: "00000000-0000-4000-8000-0000000000a1",
  map_id: "00000000-0000-4000-8000-0000000000e2",
  title: "Cam over A",
  side: "side_a",
  stand_screenshot_url: "https://img.example/p-stand.webp",
  aim_screenshot_url: "https://img.example/p-aim.webp",
  target_zone: zoneRead("A Site"),
  stand_zone: zoneRead("A Main"),
  utility_type: utilityTypeRead("spycam", { name: "Spycam", placement: "placed", agent: agentRead("cypher", "Sentinel", "Cypher") }),
});

function api(lineup: typeof THROWN) {
  return {
    "GET /games": ok(GAMES),
    "GET /games/cs2/maps": ok(MAPS),
    "GET /games/valorant/maps": ok([{ id: "00000000-0000-4000-8000-0000000000e2", slug: "ascent", name: "Ascent", minimap_url: null }]),
    [`GET /lineups/${lineup.id}`]: ok(lineup),
  };
}

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
});

describe("a lineup with clips", () => {
  it("shows what it is and where, its chips and technique", async () => {
    serve(api(THROWN));
    await renderApp(`/lineups/${THROWN.id}`);
    expect(await screen.findByRole("header", { name: "Window from Sniper Nest" })).toBeTruthy();
    expect(screen.getByText("Counter-Strike 2 · Mirage")).toBeTruthy();
    expect(screen.getByText("Pop it just before the push")).toBeTruthy();
    expect(screen.getByText("CT")).toBeTruthy();
    expect(screen.getByText("Smoke")).toBeTruthy();
    expect(screen.getByText("12s setup")).toBeTruthy();
    expect(screen.getByText("Jumpthrow + LMB")).toBeTruthy();
    expect(screen.getByText(/Stand on the box/)).toBeTruthy();
  });

  it("names the screen after the lineup in the header", async () => {
    serve(api(THROWN));
    await renderApp(`/lineups/${THROWN.id}`);
    await screen.findByTestId("lineup-detail");
    expect(propValues(screen.toJSON(), "title")).toContain("Window from Sniper Nest");
  });

  it("plays the stand, throw and landing clips, with the still for the aim", async () => {
    serve(api(THROWN));
    await renderApp(`/lineups/${THROWN.id}`);
    await screen.findByTestId("lineup-detail");
    expect(within(screen.getByTestId("lineup-pane-stand")).getByTestId(`clip:${STAND_CLIP}`)).toBeTruthy();
    expect(within(screen.getByTestId("lineup-pane-throw")).getByTestId(`clip:${THROW_CLIP}`)).toBeTruthy();
    expect(within(screen.getByTestId("lineup-pane-landing")).getByTestId(`clip:${LANDING_CLIP}`)).toBeTruthy();
    expect(within(screen.getByTestId("lineup-pane-aim")).queryByTestId(/^clip:/)).toBeNull();
    expect(screen.getByLabelText("Pop it just before the push, throw looping clip")).toBeTruthy();
  });

  it("falls back to the still when a clip can't load", async () => {
    serve(api(THROWN));
    await renderApp(`/lineups/${THROWN.id}`);
    await screen.findByTestId("lineup-detail");
    const { emitClipStatus } = jest.requireMock<{ emitClipStatus: (source: string, status: string) => void }>("expo-video");
    await act(async () => emitClipStatus(THROW_CLIP, "error"));
    expect(within(screen.getByTestId("lineup-pane-throw")).queryByTestId(`clip:${THROW_CLIP}`)).toBeNull();
    expect(within(screen.getByTestId("lineup-pane-stand")).getByTestId(`clip:${STAND_CLIP}`)).toBeTruthy();
    expect(screen.getByLabelText("Pop it just before the push, throw")).toBeTruthy();
  });
});

describe("a placed utility's lineup, which has no throw clip", () => {
  it("says the throw is not needed rather than that a clip is missing", async () => {
    serve(api(PLACED));
    await renderApp(`/lineups/${PLACED.id}`);
    expect(await screen.findByText("Placed, no throw")).toBeTruthy();
    expect(screen.getByText("Mounted in place")).toBeTruthy();
    expect(screen.queryByText("No clip yet")).toBeNull();
  });

  it("shows where it lands when it has no landing picture", async () => {
    serve(api(PLACED));
    await renderApp(`/lineups/${PLACED.id}`);
    const landing = await screen.findByTestId("lineup-pane-landing");
    expect(within(landing).getByText("Lands in")).toBeTruthy();
    expect(within(landing).getByText("A Site")).toBeTruthy();
    expect(screen.getByText("Atk")).toBeTruthy();
    expect(screen.getByLabelText("landing: Lands in A Site")).toBeTruthy();
    expect(screen.getByLabelText("throw: Placed, no throw Mounted in place")).toBeTruthy();
    expect(screen.queryByText("Notes")).toBeNull();
  });
});

describe("loading and failing", () => {
  it("shows a skeleton of the screen while it loads", async () => {
    serve({ ...api(THROWN), [`GET /lineups/${THROWN.id}`]: () => new Promise(() => undefined) });
    await renderApp(`/lineups/${THROWN.id}`);
    expect(await screen.findByTestId("lineup-skeleton")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Loading lineup" })).toBeTruthy();
  });

  it("offers a retry when the lineup can't load", async () => {
    let attempts = 0;
    serve({ ...api(THROWN), [`GET /lineups/${THROWN.id}`]: () => (++attempts === 1 ? { status: 500, data: null } : { status: 200, data: THROWN }) });
    await renderApp(`/lineups/${THROWN.id}`);
    expect(await screen.findByText("Couldn't load this lineup.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("header", { name: "Window from Sniper Nest" })).toBeTruthy();
  });

  it("still shows the lineup when the game and map can't be named", async () => {
    serve({ ...api(THROWN), "GET /games": () => ({ status: 500, data: null }) });
    await renderApp(`/lineups/${THROWN.id}`);
    expect(await screen.findByRole("header", { name: "Window from Sniper Nest" })).toBeTruthy();
    expect(screen.queryByText(/ · /)).toBeNull();
  });
});
