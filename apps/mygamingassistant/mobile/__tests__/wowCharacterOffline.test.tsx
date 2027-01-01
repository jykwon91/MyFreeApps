import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, stopUsingSelectedCharacter, usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import {
  CHARACTER_NO_RESPONSE_MESSAGE,
  CHARACTER_NOT_FOUND_MESSAGE,
  CHARACTER_RATE_LIMITED_MESSAGE,
  isServerUnreachable,
} from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { fakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { File } from "expo-file-system";
import { act, renderHook, screen, waitFor } from "@testing-library/react-native";
import { CHARACTER_TEST_IDS, SAVED_SHEET_MAX_CHARS, SAVED_SHEET_MESSAGES } from "../src/constants/wowCharacter";
import { store } from "../src/lib/store";
import { discardSavedCharacterSheet, saveCharacterSheet, useSavedCharacterSheet } from "../src/lib/savedCharacterSheet";
import { formatSavedTime } from "../src/utils/formatSavedTime";
import { parseSavedCharacterSheet } from "../src/utils/parseSavedCharacterSheet";
import { appBuildId } from "../src/utils/appBuildId";
import { renderApp } from "../test-support/renderApp";
import { testCharacter } from "../test-support/wowCharacterFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const HUB = "/wow-forever/character";
const SHEET = `${HUB}/test-character`;
const ASK = "GET /wow/characters/test-character";
const ok = (data: unknown) => () => ({ status: 200, data });
const fail = (status: number) => () => ({ status, data: { detail: "no" } });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
const SAVED_AT = Date.parse("2026-12-05T12:00:00Z");
const HIDDEN = { includeHiddenElements: true };
const writes = jest.spyOn(File.prototype, "writeSync");
const PICTURE = "Test Character in their current gear";

function select(slug: string | null) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 37, characterSlug: slug, zoneId: null, position: null });
}

beforeEach(() => {
  writeStored(RECENT_CHARACTERS_STORAGE_KEY, []);
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  discardSavedCharacterSheet();
  writes.mockClear();
});

describe("which failures let a saved sheet stand in", () => {
  it.each([
    [{ status: "FETCH_ERROR" }, true],
    [{ status: 500 }, true],
    [{ status: 503 }, true],
    [{ status: 404 }, false],
    [{ status: 400 }, false],
    [{ status: 429 }, false],
    [undefined, false],
  ])("%j: %s", (error, unreachable) => {
    expect(isServerUnreachable(error)).toBe(unreachable);
  });
});

describe("the time a sheet was saved", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  it("has no year in this year, and has one in another", () => {
    expect(formatSavedTime(Date.parse("2026-12-04T20:00:00Z"), now)).not.toMatch(/2026/);
    expect(formatSavedTime(Date.parse("2025-12-04T20:00:00Z"), now)).toMatch(/2025/);
  });
});

describe("the saved sheet's text", () => {
  const build = appBuildId();
  const entry = (patch: Record<string, unknown> = {}) => JSON.stringify({ version: 1, build, slug: "test-character", savedAt: SAVED_AT, character: testCharacter(), ...patch });
  const parse = (text: string | null) => parseSavedCharacterSheet(text, build);

  it("reads back what was saved", () => {
    expect(parse(entry())).toEqual({ version: 1, build, slug: "test-character", savedAt: SAVED_AT, character: testCharacter() });
  });

  it("is nothing for another build, whose sheet may be shaped differently", () => {
    expect(parseSavedCharacterSheet(entry(), "9.9.9+1")).toBeNull();
    expect(parse(entry({ build: undefined }))).toBeNull();
  });

  it.each([
    ["nothing", null],
    ["not JSON", "{"],
    ["another version", entry({ version: 2 })],
    ["a different character than it says", entry({ slug: "someone-else" })],
    ["no time", entry({ savedAt: "yesterday" })],
    ["a sheet missing its gear", entry({ character: { ...testCharacter(), items: null } })],
    ["collections without mounts and pets", entry({ character: { ...testCharacter(), collections: {} } })],
    ["no talents field", entry({ character: (({ talents: _t, ...rest }) => rest)(testCharacter()) })],
  ])("refuses %s", (_name, text) => {
    expect(parse(text)).toBeNull();
  });
});

describe("keeping one sheet, bounded", () => {
  it("replaces the one saved with the next", async () => {
    const { result } = await renderHook(() => useSavedCharacterSheet());
    await act(async () => saveCharacterSheet(testCharacter(), SAVED_AT));
    await act(async () => saveCharacterSheet(testCharacter({ slug: "ada-vale", name: "Ada" }), SAVED_AT + 1));
    expect(result.current?.slug).toBe("ada-vale");
  });

  it("is in the cache folder, out of backups", async () => {
    await act(async () => saveCharacterSheet(testCharacter(), SAVED_AT));
    expect(fakeFiles().some((file) => file.startsWith("cache:") && file.endsWith("wow-saved-character.json"))).toBe(true);
    expect(fakeFiles().some((file) => file.startsWith("doc:") && file.endsWith("wow-saved-character.json"))).toBe(false);
  });

  it("measures what the file holds, escaping included, not the entry's text", async () => {
    const { result } = await renderHook(() => useSavedCharacterSheet());
    await act(async () => saveCharacterSheet(testCharacter(), SAVED_AT));
    // Quotes are escaped twice (in the entry, then in the file's string): this is under the limit as plain text and over as stored.
    const quotes = '"'.repeat(Math.floor(SAVED_SHEET_MAX_CHARS / 3));
    expect(JSON.stringify({ version: 1, guild: quotes }).length).toBeLessThan(SAVED_SHEET_MAX_CHARS);
    await act(async () => saveCharacterSheet(testCharacter({ guild: quotes }), SAVED_AT + 1));
    expect(result.current?.savedAt).toBe(SAVED_AT);
  });

  it("allows a real, full sheet many times over", () => {
    expect(JSON.stringify(JSON.stringify(testCharacter())).length * 9).toBeLessThan(SAVED_SHEET_MAX_CHARS);
  });
});

describe("saving the selected character's sheet", () => {
  it("is done after a load, with the build that saved it", async () => {
    select("test-character");
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: ok(testCharacter()) });
    await renderApp(HUB);
    await waitFor(() => expect(result.current?.slug).toBe("test-character"));
    expect(result.current?.character).toEqual(testCharacter());
    expect(result.current?.build).toBe(appBuildId());
  });

  it("is not rewritten by a poll or refresh that finds the same answer", async () => {
    select("test-character");
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: ok(testCharacter()) });
    await renderApp(SHEET);
    await waitFor(() => expect(result.current?.slug).toBe("test-character"));
    const first = writes.mock.calls.length;
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet, HIDDEN).props.refreshControl.props.onRefresh());
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet, HIDDEN).props.refreshControl.props.onRefresh());
    expect(writes.mock.calls.length).toBe(first);
  });

  it("is not done for a character nobody selected", async () => {
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: ok(testCharacter()) });
    await renderApp(SHEET);
    await screen.findByLabelText(PICTURE, HIDDEN);
    expect(result.current).toBeNull();
  });

  it("is not done when the load failed", async () => {
    select("test-character");
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: fail(503) });
    await renderApp(HUB);
    await screen.findByRole("button", { name: /^MGA's pages use/, ...HIDDEN });
    expect(result.current).toBeNull();
  });

  it("is dropped for good when Blizzard no longer has the character", async () => {
    select("test-character");
    let gone = false;
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: () => (gone ? { status: 404, data: { detail: "no" } } : { status: 200, data: testCharacter() }) });
    await renderApp(SHEET);
    await waitFor(() => expect(result.current?.slug).toBe("test-character"));
    gone = true;
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet, HIDDEN).props.refreshControl.props.onRefresh());
    await waitFor(() => expect(result.current).toBeNull());
  });
});

describe("not mistaking the cached answer for a new one", () => {
  it("leaves nothing saved after Blizzard said no and then the network failed", async () => {
    select("test-character");
    let mode: "ok" | "gone" | "down" = "ok";
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({
      [ASK]: () => {
        if (mode === "gone") return { status: 404, data: { detail: "no" } };
        if (mode === "down") return Promise.reject(new Error("offline"));
        return { status: 200, data: testCharacter() };
      },
    });
    await renderApp(SHEET);
    await waitFor(() => expect(result.current?.slug).toBe("test-character"));
    const refresh = () => act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet, HIDDEN).props.refreshControl.props.onRefresh());
    mode = "gone";
    await refresh();
    await waitFor(() => expect(result.current).toBeNull());
    mode = "down";
    await refresh();
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(result.current).toBeNull();
  });

  it("keeps the saved time when the screens leave and come back while the answer is still cached", async () => {
    select("test-character");
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: ok(testCharacter()) });
    await renderApp(HUB);
    await waitFor(() => expect(result.current?.slug).toBe("test-character"));
    const savedAt = result.current?.savedAt;
    await screen.unmount();
    await act(async () => jest.advanceTimersByTimeAsync(5000));
    await renderApp(HUB);
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(result.current?.savedAt).toBe(savedAt);
  });
});

describe("opening the saved sheet", () => {
  beforeEach(async () => {
    select("test-character");
    await act(async () => saveCharacterSheet(testCharacter({ level: 41 }), SAVED_AT));
  });
  const offlineBanner = () => SAVED_SHEET_MESSAGES.offline(formatSavedTime(SAVED_AT));
  const refreshingBanner = () => SAVED_SHEET_MESSAGES.refreshing(formatSavedTime(SAVED_AT));

  it.each([
    ["no connection", offline],
    ["a server error", fail(503)],
  ])("with %s: shows it under a banner with the time and how to try again, never as fresh", async (_name, route) => {
    serve({ [ASK]: route });
    await renderApp(SHEET);
    expect(await screen.findByText(offlineBanner(), HIDDEN)).toBeTruthy();
    expect(offlineBanner()).toContain("Pull down to try again.");
    expect(screen.getByTestId(CHARACTER_TEST_IDS.gear, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(CHARACTER_TEST_IDS.line, HIDDEN)).toHaveTextContent(/^Level 41 /);
  });

  it("shows at once while the live request runs, as not the latest, and gives way to it when it lands", async () => {
    let answer: () => void = () => {};
    serve({ [ASK]: () => new Promise((resolve) => (answer = () => resolve({ status: 200, data: testCharacter({ level: 42 }) }))) });
    await renderApp(SHEET);
    expect(await screen.findByText(refreshingBanner(), HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(CHARACTER_TEST_IDS.line, HIDDEN)).toHaveTextContent(/^Level 41 /);
    await act(async () => answer());
    await waitFor(() => expect(screen.getByTestId(CHARACTER_TEST_IDS.line, HIDDEN)).toHaveTextContent(/^Level 42 /));
    expect(screen.queryByText(refreshingBanner(), HIDDEN)).toBeNull();
  });

  it.each([
    ["Blizzard not having the name", fail(404), CHARACTER_NOT_FOUND_MESSAGE],
    ["a rate limit", fail(429), CHARACTER_RATE_LIMITED_MESSAGE],
  ])("is not used for %s", async (_name, route, message) => {
    serve({ [ASK]: route });
    await renderApp(SHEET);
    await screen.findByText(message, HIDDEN);
    expect(screen.queryByText(offlineBanner(), HIDDEN)).toBeNull();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.gear, HIDDEN)).toBeNull();
  });

  it("stays on the saved sheet while a retry is still failing", async () => {
    serve({ [ASK]: offline });
    await renderApp(SHEET);
    await screen.findByText(offlineBanner(), HIDDEN);
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet, HIDDEN).props.refreshControl.props.onRefresh());
    expect(screen.getByText(offlineBanner(), HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(CHARACTER_TEST_IDS.gear, HIDDEN)).toBeTruthy();
  });

  it("says in the picture's frame that none is saved, and asks for none", async () => {
    serve({ [ASK]: offline });
    await renderApp(SHEET);
    await screen.findByText(offlineBanner(), HIDDEN);
    expect(screen.getByText(SAVED_SHEET_MESSAGES.pictureNotSaved, HIDDEN)).toBeTruthy();
    expect(screen.queryByLabelText(PICTURE, HIDDEN)).toBeNull();
  });

  it("offers nothing that would change the selection, which would blank the screen being read", async () => {
    serve({ [ASK]: offline });
    await renderApp(SHEET);
    await screen.findByText(offlineBanner(), HIDDEN);
    for (const id of [CHARACTER_TEST_IDS.use, CHARACTER_TEST_IDS.stopUsing, CHARACTER_TEST_IDS.forget]) expect(screen.queryByTestId(id, HIDDEN)).toBeNull();
  });

  it("is not shown for another character's sheet", async () => {
    serve({ "GET /wow/characters/other-name": offline });
    await renderApp(`${HUB}/other-name`);
    await screen.findByText(CHARACTER_NO_RESPONSE_MESSAGE, HIDDEN);
    expect(screen.queryByText(offlineBanner(), HIDDEN)).toBeNull();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.gear, HIDDEN)).toBeNull();
  });

  it("shows on the hub's card, marked as of when it was saved, under the saved name", async () => {
    await act(async () => saveCharacterSheet(testCharacter({ slug: "zoe-character", name: "Zoé", level: 41 }), SAVED_AT));
    select("zoe-character");
    serve({ "GET /wow/characters/zoe-character": offline });
    await renderApp(HUB);
    const line = SAVED_SHEET_MESSAGES.cardLine("Level 41 Gnome Warlock", formatSavedTime(SAVED_AT));
    expect(await screen.findByRole("button", { name: `MGA's pages use Zoé Character, ${line}`, ...HIDDEN })).toBeTruthy();
  });

  it("falls back to the failure screen, not a crash, for a file the sheet can't draw, and removes it", async () => {
    // Passes the checks, but the sheet reads more than they do.
    const broken = { ...testCharacter({ level: 41 }), items: [{ slot: "HEAD" }], stats: { oops: true } } as never;
    await act(async () => saveCharacterSheet(broken, SAVED_AT));
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: offline });
    await renderApp(SHEET);
    expect(await screen.findByText(CHARACTER_NO_RESPONSE_MESSAGE, HIDDEN)).toBeTruthy();
    await waitFor(() => expect(result.current).toBeNull());
  });
});

describe("what ends the saved sheet", () => {
  it.each([
    ["stopping using the character", null],
    ["using another character", "other-name"],
  ])("%s removes it", async (_name, next) => {
    select("test-character");
    const saved = await renderHook(() => useSavedCharacterSheet());
    const settings = await renderHook(() => usePlayerSettings());
    serve({ [ASK]: ok(testCharacter()), "GET /wow/characters/other-name": offline });
    await renderApp(HUB);
    await waitFor(() => expect(saved.result.current?.slug).toBe("test-character"));
    await act(async () => settings.result.current[1]({ characterSlug: next }));
    await waitFor(() => expect(saved.result.current).toBeNull());
  });

  it("is back when stopping is undone, with no connection to fetch it again", async () => {
    select("test-character");
    const saved = await renderHook(() => useSavedCharacterSheet());
    const settings = await renderHook(() => usePlayerSettings());
    serve({ [ASK]: ok(testCharacter()) });
    await renderApp(HUB);
    await waitFor(() => expect(saved.result.current?.slug).toBe("test-character"));
    const savedAt = saved.result.current?.savedAt;
    const undo = stopUsingSelectedCharacter();
    await waitFor(() => expect(saved.result.current).toBeNull());
    await act(async () => undo());
    await waitFor(() => expect(saved.result.current?.slug).toBe("test-character"));
    // The cached answer must not restamp it as new.
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(saved.result.current?.savedAt).toBe(savedAt);
    expect(settings.result.current[0].characterSlug).toBe("test-character");
  });
});
