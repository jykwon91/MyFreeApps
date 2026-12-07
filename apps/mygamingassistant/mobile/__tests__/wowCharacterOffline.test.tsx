import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, stopUsingSelectedCharacter, usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import {
  CHARACTER_NO_RESPONSE_MESSAGE,
  CHARACTER_NOT_FOUND_MESSAGE,
  CHARACTER_RATE_LIMITED_MESSAGE,
} from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, renderHook, screen, waitFor } from "@testing-library/react-native";
import { CHARACTER_MESSAGES, CHARACTER_TEST_IDS, SAVED_SHEET_MAX_CHARS, SAVED_SHEET_MESSAGES } from "../src/constants/wowCharacter";
import { store } from "../src/lib/store";
import { clearSavedCharacterSheet, saveCharacterSheet, useSavedCharacterSheet } from "../src/lib/savedCharacterSheet";
import { formatSavedTime } from "../src/utils/formatSavedTime";
import { parseSavedCharacterSheet } from "../src/utils/parseSavedCharacterSheet";
import { savedSheetUsable } from "../src/utils/savedSheetUsable";
import { renderApp } from "../test-support/renderApp";
import { jasonKwon } from "../test-support/wowCharacterFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const HUB = "/wow-forever/character";
const SHEET = `${HUB}/jason-kwon`;
const ASK = "GET /wow/characters/jason-kwon";
const ok = (data: unknown) => () => ({ status: 200, data });
const fail = (status: number) => () => ({ status, data: { detail: "no" } });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
const SAVED_AT = Date.parse("2026-12-05T12:00:00Z");
const HIDDEN = { includeHiddenElements: true };
const PICTURE = "Jason Kwon in their current gear";

function select(slug: string | null) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 37, characterSlug: slug, zoneId: null, position: null });
}

beforeEach(() => {
  writeStored(RECENT_CHARACTERS_STORAGE_KEY, []);
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  clearSavedCharacterSheet();
});

describe("which failures let a saved sheet stand in", () => {
  it.each([
    [{ status: "FETCH_ERROR" }, true],
    [{ status: 500 }, true],
    [{ status: 502 }, true],
    [{ status: 503 }, true],
    [{ status: 404 }, false],
    [{ status: 400 }, false],
    [{ status: 429 }, false],
    [undefined, false],
  ])("%j: %s", (error, usable) => {
    // RTK Query's offline error has a string status, which reads as no answer.
    expect(savedSheetUsable(error)).toBe(usable);
  });
});

describe("the saved sheet's text", () => {
  const entry = (patch: Record<string, unknown> = {}) => JSON.stringify({ version: 1, slug: "jason-kwon", savedAt: SAVED_AT, character: jasonKwon(), ...patch });

  it("reads back what was saved", () => {
    expect(parseSavedCharacterSheet(entry())).toEqual({ version: 1, slug: "jason-kwon", savedAt: SAVED_AT, character: jasonKwon() });
  });

  it.each([
    ["nothing", null],
    ["not JSON", "{"],
    ["another version", entry({ version: 2 })],
    ["a different character than it says", entry({ slug: "someone-else" })],
    ["no time", entry({ savedAt: "yesterday" })],
    ["a sheet missing its gear", entry({ character: { ...jasonKwon(), items: null } })],
  ])("refuses %s", (_name, text) => {
    expect(parseSavedCharacterSheet(text)).toBeNull();
  });
});

describe("keeping one sheet, bounded", () => {
  it("replaces the one saved with the next", async () => {
    const { result } = await renderHook(() => useSavedCharacterSheet());
    await act(async () => saveCharacterSheet(jasonKwon(), SAVED_AT));
    await act(async () => saveCharacterSheet(jasonKwon({ slug: "ada-vale", name: "Ada" }), SAVED_AT + 1));
    expect(result.current?.slug).toBe("ada-vale");
  });

  it("won't keep one too large to rewrite on every save, and keeps the one it has", async () => {
    const { result } = await renderHook(() => useSavedCharacterSheet());
    await act(async () => saveCharacterSheet(jasonKwon(), SAVED_AT));
    await act(async () => saveCharacterSheet(jasonKwon({ guild: "x".repeat(SAVED_SHEET_MAX_CHARS) }), SAVED_AT + 1));
    expect(result.current?.savedAt).toBe(SAVED_AT);
  });
});

describe("saving the selected character's sheet", () => {
  it("is done after a load, with the time it loaded", async () => {
    select("jason-kwon");
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: ok(jasonKwon()) });
    await renderApp(HUB);
    await waitFor(() => expect(result.current?.slug).toBe("jason-kwon"));
    expect(result.current?.character).toEqual(jasonKwon());
    expect(result.current?.savedAt).toBeGreaterThan(0);
  });

  it("is not done for a character nobody selected", async () => {
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: ok(jasonKwon()) });
    await renderApp(SHEET);
    await screen.findByLabelText(PICTURE, HIDDEN);
    expect(result.current).toBeNull();
  });

  it("is not done when the load failed", async () => {
    select("jason-kwon");
    const { result } = await renderHook(() => useSavedCharacterSheet());
    serve({ [ASK]: fail(503) });
    await renderApp(HUB);
    await screen.findByRole("button", { name: /^MGA's pages use/, ...HIDDEN });
    expect(result.current).toBeNull();
  });
});

describe("opening the saved sheet", () => {
  beforeEach(async () => {
    select("jason-kwon");
    await act(async () => saveCharacterSheet(jasonKwon({ level: 41 }), SAVED_AT));
  });
  const banner = () => SAVED_SHEET_MESSAGES.banner(formatSavedTime(SAVED_AT));

  it.each([
    ["no connection", offline],
    ["a server error", fail(503)],
  ])("with %s: shows it under a banner with the time it was saved, never as fresh", async (_name, route) => {
    serve({ [ASK]: route });
    await renderApp(SHEET);
    expect(await screen.findByText(banner(), HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(CHARACTER_TEST_IDS.gear, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(CHARACTER_TEST_IDS.line, HIDDEN)).toHaveTextContent(/^Level 41 /);
  });

  it.each([
    ["Blizzard not having the name", fail(404), CHARACTER_NOT_FOUND_MESSAGE],
    ["a rate limit", fail(429), CHARACTER_RATE_LIMITED_MESSAGE],
  ])("is not used for %s", async (_name, route, message) => {
    serve({ [ASK]: route });
    await renderApp(SHEET);
    await screen.findByText(message, HIDDEN);
    expect(screen.queryByText(banner(), HIDDEN)).toBeNull();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.gear, HIDDEN)).toBeNull();
  });

  it("gives way to the live sheet once the server answers again", async () => {
    let up = false;
    serve({ [ASK]: () => (up ? { status: 200, data: jasonKwon({ level: 42 }) } : Promise.reject(new Error("offline"))) });
    await renderApp(SHEET);
    await screen.findByText(banner(), HIDDEN);
    up = true;
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet, HIDDEN).props.refreshControl.props.onRefresh());
    await waitFor(() => expect(screen.getByTestId(CHARACTER_TEST_IDS.line, HIDDEN)).toHaveTextContent(/^Level 42 /));
    expect(screen.queryByText(banner(), HIDDEN)).toBeNull();
  });

  it("stays on the saved sheet while a retry is still failing", async () => {
    serve({ [ASK]: offline });
    await renderApp(SHEET);
    await screen.findByText(banner(), HIDDEN);
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet, HIDDEN).props.refreshControl.props.onRefresh());
    expect(screen.getByText(banner(), HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(CHARACTER_TEST_IDS.gear, HIDDEN)).toBeTruthy();
  });

  it("draws the picture as text when it can't load, since none is saved", async () => {
    serve({ [ASK]: offline });
    await renderApp(SHEET);
    await screen.findByText(banner(), HIDDEN);
    await fireEvent(await screen.findByLabelText(PICTURE, HIDDEN), "error", { nativeEvent: { error: "no connection" } });
    expect(screen.getByText(CHARACTER_MESSAGES.pictureFailed, HIDDEN)).toBeTruthy();
  });

  it("is not shown for another character's sheet", async () => {
    serve({ "GET /wow/characters/other-name": offline });
    await renderApp(`${HUB}/other-name`);
    await screen.findByText(CHARACTER_NO_RESPONSE_MESSAGE, HIDDEN);
    expect(screen.queryByText(banner(), HIDDEN)).toBeNull();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.gear, HIDDEN)).toBeNull();
  });

  it("shows on the hub's card, marked as saved", async () => {
    serve({ [ASK]: offline });
    await renderApp(HUB);
    const line = SAVED_SHEET_MESSAGES.cardLine("Level 41 Gnome Warlock", formatSavedTime(SAVED_AT));
    expect(await screen.findByRole("button", { name: `MGA's pages use Jason Kwon, ${line}`, ...HIDDEN })).toBeTruthy();
  });
});

describe("what ends the saved sheet", () => {
  it.each([
    ["stopping using the character", null],
    ["using another character", "other-name"],
  ])("%s removes it", async (_name, next) => {
    select("jason-kwon");
    const saved = await renderHook(() => useSavedCharacterSheet());
    const settings = await renderHook(() => usePlayerSettings());
    serve({ [ASK]: ok(jasonKwon()), "GET /wow/characters/other-name": offline });
    await renderApp(HUB);
    await waitFor(() => expect(saved.result.current?.slug).toBe("jason-kwon"));
    await act(async () => settings.result.current[1]({ characterSlug: next }));
    await waitFor(() => expect(saved.result.current).toBeNull());
  });

  it("is back when stopping is undone, with no connection to fetch it again", async () => {
    select("jason-kwon");
    const saved = await renderHook(() => useSavedCharacterSheet());
    const settings = await renderHook(() => usePlayerSettings());
    serve({ [ASK]: ok(jasonKwon()) });
    await renderApp(HUB);
    await waitFor(() => expect(saved.result.current?.slug).toBe("jason-kwon"));
    const undo = stopUsingSelectedCharacter();
    await waitFor(() => expect(saved.result.current).toBeNull());
    await act(async () => undo());
    await waitFor(() => expect(saved.result.current?.slug).toBe("jason-kwon"));
    expect(settings.result.current[0].characterSlug).toBe("jason-kwon");
  });
});
