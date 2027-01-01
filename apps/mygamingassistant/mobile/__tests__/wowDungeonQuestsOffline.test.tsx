import { QUESTS_DONE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/dungeons/questProgressConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, stopUsingSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { questLines } from "@mygamingassistant/api-client/wow/lib/dungeons/questLines";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, renderHook, screen, waitFor, within } from "@testing-library/react-native";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_TEST_IDS, SAVED_QUESTS_MAX_CHARS } from "../src/constants/wowDungeons";
import { discardSavedCompletedQuests, saveCompletedQuests, useSavedCompletedQuests } from "../src/lib/savedCompletedQuests";
import { store } from "../src/lib/store";
import { formatSavedTime } from "../src/utils/formatSavedTime";
import { appBuildId } from "../src/utils/appBuildId";
import { parseSavedCompletedQuests } from "../src/utils/parseSavedCompletedQuests";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PATH = "/wow-forever/dungeons/deadmines";
const ASK = "GET /wow/characters/test-character/quests/completed";
const SAVED_AT = Date.parse("2026-12-05T12:00:00Z");
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
const ok = (ids: number[]): FakeRoute => () => ({ status: 200, data: { quest_ids: ids } });
const notFound: FakeRoute = () => ({ status: 404, data: { detail: "no" } });
let stepId: number;
let stepTitle: string;
let stepsInLine: number;

function select(slug: string | null) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 37, characterSlug: slug, zoneId: null, position: null });
}
const tick = () => screen.getAllByTestId(DUNGEON_TEST_IDS.line)[0];
const stepBox = () => within(tick()).getByRole("checkbox", { name: BEFORE_YOU_GO_MESSAGES.stepLabel(2, stepsInLine, stepTitle) });

beforeAll(async () => {
  const data = await jest.requireActual("@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons").loadDungeons();
  void loadDungeons;
  const line = questLines(data.dungeons.find((each: { slug: string }) => each.slug === "deadmines").quests, FACTION.alliance)[0];
  stepId = line.steps[1].id;
  stepTitle = line.steps[1].title;
  stepsInLine = line.steps.length;
});

beforeEach(() => {
  for (const key of [QUESTS_DONE_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  discardSavedCompletedQuests();
  resetFakeFiles();
  store.dispatch(baseApi.util.resetApiState());
});

describe("the saved completed quests' text", () => {
  const build = appBuildId();
  const entry = (patch: Record<string, unknown> = {}) => JSON.stringify({ version: 1, build, slug: "test-character", savedAt: SAVED_AT, ids: [1, 2, 3], ...patch });

  it("reads back what was saved", () => {
    expect(parseSavedCompletedQuests(entry(), build)).toEqual({ version: 1, build, slug: "test-character", savedAt: SAVED_AT, ids: [1, 2, 3] });
  });

  it("is nothing for another build or version", () => {
    expect(parseSavedCompletedQuests(entry(), "9.9.9+1")).toBeNull();
    expect(parseSavedCompletedQuests(entry({ version: 2 }), build)).toBeNull();
  });

  it.each([
    ["nothing", null],
    ["not JSON", "{"],
    ["no time", entry({ savedAt: "yesterday" })],
    ["no character", entry({ slug: 7 })],
    ["ids that aren't a list", entry({ ids: "1,2" })],
    ["ids with a word in them", entry({ ids: [1, "two"] })],
    ["ids with a fraction", entry({ ids: [1.5] })],
  ])("refuses %s", (_name, text) => {
    expect(parseSavedCompletedQuests(text, build)).toBeNull();
  });
});

describe("keeping one list, bounded", () => {
  it("replaces the one saved with the next, in the cache folder and out of backups", async () => {
    const { result } = await renderHook(() => useSavedCompletedQuests());
    await act(async () => saveCompletedQuests("test-character", [1], SAVED_AT));
    await act(async () => saveCompletedQuests("ada-vale", [2], SAVED_AT + 1));
    expect(result.current).toMatchObject({ slug: "ada-vale", ids: [2], build: appBuildId() });
    expect(fakeFiles().some((file) => file.startsWith("cache:") && file.endsWith("wow-saved-completed-quests.json"))).toBe(true);
    expect(fakeFiles().some((file) => file.startsWith("doc:") && file.endsWith("wow-saved-completed-quests.json"))).toBe(false);
  });

  it("keeps the one already saved when the next is over the limit, and allows every quest in the game many times over", async () => {
    const { result } = await renderHook(() => useSavedCompletedQuests());
    await act(async () => saveCompletedQuests("test-character", [1], SAVED_AT));
    await act(async () => saveCompletedQuests("test-character", Array.from({ length: SAVED_QUESTS_MAX_CHARS }, (_, at) => at), SAVED_AT + 1));
    expect(result.current?.savedAt).toBe(SAVED_AT);
    // About 10,000 quest ids is more than the game has.
    expect(JSON.stringify(JSON.stringify({ ids: Array.from({ length: 10_000 }, (_, at) => 10_000 + at) })).length).toBeLessThan(SAVED_QUESTS_MAX_CHARS);
  });
});

describe("the dungeon page with no connection", () => {
  it("saves what Battle.net says is done after a load", async () => {
    select("test-character");
    serve({ [ASK]: ok([stepId]) });
    const { result } = await renderHook(() => useSavedCompletedQuests());
    await renderApp(PATH);
    await waitFor(() => expect(result.current).toMatchObject({ slug: "test-character", ids: [stepId] }));
  });

  it("cold starts offline with the saved ticks shown as Battle.net's, and says as of when", async () => {
    select("test-character");
    saveCompletedQuests("test-character", [stepId], SAVED_AT);
    serve({ [ASK]: offline });
    await renderApp(PATH);
    await waitFor(() => expect(stepBox().props.accessibilityState).toEqual({ checked: true, disabled: true }));
    expect(within(tick()).getByText(BEFORE_YOU_GO_MESSAGES.battleNetChip)).toBeTruthy();
  });

  it("never shows saved ticks as fresh: a failed check says what they were saved as of", async () => {
    select("test-character");
    saveCompletedQuests("test-character", [stepId], SAVED_AT);
    serve({ [ASK]: offline });
    await renderApp(PATH);
    expect(await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetSavedError("Test Character", formatSavedTime(SAVED_AT)))).toBeTruthy();
    expect(screen.queryByText(BEFORE_YOU_GO_MESSAGES.battleNetReady("Test Character"))).toBeNull();
  });

  it("shows the saved ticks while it asks again, and says what they were saved as of", async () => {
    select("test-character");
    saveCompletedQuests("test-character", [stepId], SAVED_AT);
    serve({ [ASK]: () => new Promise(() => undefined) });
    await renderApp(PATH);
    await waitFor(() => expect(stepBox().props.accessibilityState).toEqual({ checked: true, disabled: true }));
    expect(screen.getByText(BEFORE_YOU_GO_MESSAGES.battleNetSavedLoading("Test Character", formatSavedTime(SAVED_AT)))).toBeTruthy();
  });

  it("trusts a fresh answer over the saved one, and saves it", async () => {
    select("test-character");
    saveCompletedQuests("test-character", [stepId], SAVED_AT);
    serve({ [ASK]: ok([]) });
    const { result } = await renderHook(() => useSavedCompletedQuests());
    await renderApp(PATH);
    await waitFor(() => expect(result.current?.ids).toEqual([]));
    expect(stepBox().props.accessibilityState).toEqual({ checked: false, disabled: false });
  });

  it("drops the saved list when Blizzard says the character isn't there", async () => {
    select("test-character");
    saveCompletedQuests("test-character", [stepId], SAVED_AT);
    serve({ [ASK]: notFound });
    const { result } = await renderHook(() => useSavedCompletedQuests());
    await renderApp(PATH);
    await waitFor(() => expect(result.current).toBeNull());
  });

  it("is dropped with 'Stop using', manual ticks staying, and brought back by its undo even offline", async () => {
    select("test-character");
    saveCompletedQuests("test-character", [stepId], SAVED_AT);
    serve({ [ASK]: offline });
    const { result } = await renderHook(() => useSavedCompletedQuests());
    await renderApp(PATH);
    await waitFor(() => expect(stepBox().props.accessibilityState).toEqual({ checked: true, disabled: true }));
    let undo: () => void = () => undefined;
    await act(async () => {
      undo = stopUsingSelectedCharacter();
    });
    await waitFor(() => expect(result.current).toBeNull());
    expect(stepBox().props.accessibilityState).toEqual({ checked: false, disabled: false });
    await act(async () => undo());
    await waitFor(() => expect(result.current).toMatchObject({ slug: "test-character", ids: [stepId] }));
    await waitFor(() => expect(stepBox().props.accessibilityState).toEqual({ checked: true, disabled: true }));
  });

  it("is dropped when another character is selected", async () => {
    select("test-character");
    saveCompletedQuests("test-character", [stepId], SAVED_AT);
    serve({ [ASK]: offline });
    const { result } = await renderHook(() => useSavedCompletedQuests());
    await renderApp(PATH);
    await act(async () => select("ada-vale"));
    await waitFor(() => expect(result.current).toBeNull());
  });
});
