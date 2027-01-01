import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { loadWowIconFile } from "@mygamingassistant/api-client/wow/data/icons/loadWowIconFile";
import {
  CHARACTER_BAD_NAME_MESSAGE,
  CHARACTER_NO_RESPONSE_MESSAGE,
  CHARACTER_NOT_FOUND_MESSAGE,
  CHARACTER_RATE_LIMITED_MESSAGE,
  CHARACTER_UPSTREAM_MESSAGE,
} from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { GUILD_PAGE_PATH, GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { CHARACTER_STATS_TAB_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterStatsConfig";
import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Keyboard, StyleSheet } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_RESISTANCE_MIN_WIDTH, CHARACTER_SECTION_IDS, CHARACTER_TEST_IDS } from "../src/constants/wowCharacter";
import { GUILD_HOME_TEST_IDS } from "../src/constants/wowGuildHome";
import { ITEM_MESSAGES } from "../src/constants/wowItems";
import { PHONE_WOW_PAGES } from "../src/constants/wowMenu";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { testCharacter } from "../test-support/wowCharacterFixtures";
import { testGuild } from "../test-support/wowGuildFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can hold back.
jest.mock("@mygamingassistant/api-client/wow/data/icons/loadWowIconFile", () => ({
  loadWowIconFile: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/data/icons/loadWowIconFile").loadWowIconFile),
}));

const HUB = "/wow-forever/character";
const SHEET = `${HUB}/test-character`;
const ASK = "GET /wow/characters/test-character";
const HIDDEN = { includeHiddenElements: true };
const ok = (data: unknown) => () => ({ status: 200, data });
const fail = (status: number) => () => ({ status, data: { detail: "no" } });
const never: FakeRoute = () => new Promise(() => undefined);
const dismiss = jest.spyOn(Keyboard, "dismiss");
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");

function api(routes: Record<string, FakeRoute> = {}) {
  return serve({ [ASK]: ok(testCharacter()), ...routes });
}

/** The character requests, leaving out what the screens underneath ask. */
const lookups = (sent: ReturnType<typeof api>) => sent.filter((request) => request.route.startsWith("GET /wow/characters/"));

const field = () => screen.getByLabelText(new RegExp(`^${CHARACTER_COPY.lookupLabel.replace(/[()]/g, "\\$&")}`));
const lookUpButton = () => screen.getByRole("button", { name: CHARACTER_COPY.lookUp });

const PICTURE = "Test Character in their current gear";

/** Pulls the sheet down. */
const refresh = () => act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet).props.refreshControl.props.onRefresh());

async function lookUp(name: string) {
  await fireEvent.changeText(field(), name);
  await fireEvent.press(lookUpButton());
}

const savedSettings = () => readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => raw as Record<string, unknown>, {});

const saveSelected = (level: number) =>
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level, characterSlug: "test-character", zoneId: null, position: null });

beforeEach(() => {
  // The stores keep their last value in memory, so they are written back empty, not just removed.
  writeStored(RECENT_CHARACTERS_STORAGE_KEY, []);
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY, CHARACTER_STATS_TAB_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  dismiss.mockClear();
  announce.mockClear();
});

describe("the character hub", () => {
  it("is on the WoW menu", async () => {
    api();
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Your character, / }));
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.hub)).toBeTruthy();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.selected)).toBeNull();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.recent)).toBeNull();
  });

  it("won't look up nothing", async () => {
    const sent = api();
    await renderApp(HUB);
    await fireEvent.changeText(field(), "   ");
    expect(lookUpButton()).toBeDisabled();
    await fireEvent(field(), "submitEditing");
    expect(lookups(sent)).toHaveLength(0);
  });

  it("opens the sheet only once Blizzard knows the name, with the keyboard put away, and Back finds it listed", async () => {
    let answer: () => void = () => {};
    api({ [ASK]: () => new Promise((resolve) => (answer = () => resolve({ status: 200, data: testCharacter() }))) });
    await renderApp(HUB);
    await lookUp("Test Character");
    expect(dismiss).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: CHARACTER_COPY.lookingUp })).toBeBusy();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.sheet)).toBeNull();
    await act(async () => answer());
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.sheet)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId(CHARACTER_TEST_IDS.hub)).toBeTruthy();
    expect(within(screen.getByTestId(CHARACTER_TEST_IDS.recent)).getByRole("button", { name: "Test Character" })).toBeTruthy();
    expect(field().props.value).toBe("");
  });

  it("takes the keyboard's search key as Look up", async () => {
    api();
    await renderApp(HUB);
    expect(field().props.returnKeyType).toBe("search");
    // The key itself leaves the keyboard up: only a request that is sent puts it away.
    expect(field().props.submitBehavior).toBe("submit");
    await fireEvent.changeText(field(), "Test Character");
    await fireEvent(field(), "submitEditing");
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.sheet)).toBeTruthy();
  });

  it.each([
    ["Test", undefined, CHARACTER_BAD_NAME_MESSAGE],
    ["Test Character", fail(404), CHARACTER_NOT_FOUND_MESSAGE],
    ["Test Character", fail(429), CHARACTER_RATE_LIMITED_MESSAGE],
    ["Test Character", fail(502), CHARACTER_UPSTREAM_MESSAGE],
    ["Test Character", () => Promise.reject(new Error("offline")), CHARACTER_NO_RESPONSE_MESSAGE],
  ] as const)("says why %s can't be shown under the field, keeping what was typed: %#", async (name, route, message) => {
    api(route ? { [ASK]: route as FakeRoute } : {});
    await renderApp(HUB);
    await lookUp(name);
    expect(await screen.findByText(message)).toBeTruthy();
    expect(field().props.value).toBe(name);
    expect(field().props.accessibilityLabel).toContain(message);
    // Put away only for a request that is sent: a name to be corrected keeps the keyboard.
    expect(dismiss).toHaveBeenCalledTimes(route ? 1 : 0);
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.sheet)).toBeNull();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.recent)).toBeNull();
    await fireEvent.changeText(field(), `${name}x`);
    expect(screen.queryByText(message)).toBeNull();
  });

  it("opens nothing for someone who has moved on before the answer came", async () => {
    let answer: () => void = () => {};
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["ada-vale"]);
    api({
      [ASK]: () => new Promise((resolve) => (answer = () => resolve({ status: 200, data: testCharacter() }))),
      "GET /wow/characters/ada-vale": ok(testCharacter({ slug: "ada-vale", name: "Ada", surname: "Vale" })),
    });
    await renderApp(HUB);
    await lookUp("Test Character");
    await fireEvent.press(screen.getByRole("button", { name: "Ada Vale" }));
    await screen.findByRole("header", { name: "Ada Vale" });
    await act(async () => answer());
    expect(screen.getByRole("header", { name: "Ada Vale" })).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Test Character" })).toBeNull();
  });

  it.each([
    [404, CHARACTER_MESSAGES.selectedGone],
    [502, CHARACTER_MESSAGES.selectedFailed],
  ])("says on the selected card why there is no level after a %i", async (status, line) => {
    saveSelected(30);
    api({ [ASK]: fail(status) });
    await renderApp(HUB);
    expect(await screen.findByRole("button", { name: `MGA's pages use Test Character, ${line}` })).toBeTruthy();
  });

  it("opens a name with accents, from the field and from a link", async () => {
    const zoe = testCharacter({ slug: "zoé-character", name: "Zoé" });
    api({ "GET /wow/characters/zo%C3%A9-character": ok(zoe) });
    await renderApp(HUB);
    await lookUp("Zoé Character");
    expect(await screen.findByRole("header", { name: "Zoé Character" })).toBeTruthy();
    await act(async () => router.back());
    await act(async () => router.push(`${HUB}/zo%C3%A9-character`));
    expect(await screen.findByRole("header", { name: "Zoé Character" })).toBeTruthy();
    expect(readStored(RECENT_CHARACTERS_STORAGE_KEY, (raw) => raw as string[], [])).toEqual(["zoé-character"]);
  });

  it("opens nothing for someone who left the hub and came back before the answer", async () => {
    let answer: () => void = () => {};
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["ada-vale"]);
    api({
      [ASK]: () => new Promise((resolve) => (answer = () => resolve({ status: 200, data: testCharacter() }))),
      "GET /wow/characters/ada-vale": ok(testCharacter({ slug: "ada-vale", name: "Ada", surname: "Vale" })),
    });
    await renderApp(HUB);
    await lookUp("Test Character");
    await fireEvent.press(screen.getByRole("button", { name: "Ada Vale" }));
    await screen.findByRole("header", { name: "Ada Vale" });
    await act(async () => router.back());
    await act(async () => answer());
    expect(screen.getByTestId(CHARACTER_TEST_IDS.hub)).toBeTruthy();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.sheet)).toBeNull();
    expect(within(screen.getByTestId(CHARACTER_TEST_IDS.recent)).getByRole("button", { name: "Test Character" })).toBeTruthy();
  });

  it("asks for the selected character again on a pull down", async () => {
    saveSelected(30);
    let up = false;
    api({ [ASK]: () => (up ? { status: 200, data: testCharacter() } : { status: 502, data: null }) });
    await renderApp(HUB);
    await screen.findByRole("button", { name: `MGA's pages use Test Character, ${CHARACTER_MESSAGES.selectedFailed}` });
    up = true;
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.hub).props.refreshControl.props.onRefresh());
    expect(await screen.findByRole("button", { name: "MGA's pages use Test Character, Level 37 Gnome Warlock" })).toBeTruthy();
  });

  it("has its pull to refresh from the start, so choosing a character can't redraw the hub and lose what was typed", async () => {
    api();
    await renderApp(HUB);
    expect(screen.getByTestId(CHARACTER_TEST_IDS.hub).props.refreshControl).toBeTruthy();
    const sent = api();
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.hub).props.refreshControl.props.onRefresh());
    expect(lookups(sent)).toHaveLength(0);
  });

  it("says the level is the last loaded when a pull to refresh fails", async () => {
    saveSelected(30);
    let up = true;
    api({ [ASK]: () => (up ? { status: 200, data: testCharacter() } : { status: 502, data: null }) });
    await renderApp(HUB);
    const card = "MGA's pages use Test Character, Level 37 Gnome Warlock";
    await screen.findByRole("button", { name: card });
    expect(screen.queryByText(/last loaded/i)).toBeNull();
    up = false;
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.hub).props.refreshControl.props.onRefresh());
    expect(await screen.findByText(/last loaded/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: card })).toBeTruthy();
  });

  it("doesn't take an answer for another name as the character's, on the card or from the field", async () => {
    saveSelected(30);
    api({ [ASK]: ok(testCharacter({ slug: "someone-else" })) });
    await renderApp(HUB);
    expect(await screen.findByRole("button", { name: `MGA's pages use Test Character, ${CHARACTER_MESSAGES.selectedFailed}` })).toBeTruthy();
    await lookUp("Test Character");
    expect(await screen.findByText(CHARACTER_UPSTREAM_MESSAGE)).toBeTruthy();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.sheet)).toBeNull();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.recent)).toBeNull();
  });

  it("asks again when Look up follows an answer for another name", async () => {
    let echoed = "someone-else";
    api({ [ASK]: () => ({ status: 200, data: testCharacter({ slug: echoed }) }) });
    await renderApp(HUB);
    await lookUp("Test Character");
    expect(await screen.findByText(CHARACTER_UPSTREAM_MESSAGE)).toBeTruthy();
    echoed = "test-character";
    await lookUp("Test Character");
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.sheet)).toBeTruthy();
  });

  it("opens nothing once the whole WoW section has been left", async () => {
    let answer: () => void = () => {};
    api({ [ASK]: () => new Promise((resolve) => (answer = () => resolve({ status: 200, data: testCharacter() }))) });
    await renderApp(HUB);
    await lookUp("Test Character");
    await act(async () => router.dismissTo("/"));
    await act(async () => answer());
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.sheet)).toBeNull();
  });

  it("shows the selected character on a card of its own, left out of the names looked up before", async () => {
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["test-character", "ada-vale"]);
    saveSelected(30);
    api();
    await renderApp(HUB);
    const card = await screen.findByRole("button", { name: "MGA's pages use Test Character, Level 37 Gnome Warlock" });
    const recent = within(screen.getByTestId(CHARACTER_TEST_IDS.recent));
    expect(recent.getByRole("button", { name: "Ada Vale" })).toBeTruthy();
    expect(recent.queryByRole("button", { name: "Test Character" })).toBeNull();
    await fireEvent.press(card);
    expect(await screen.findByRole("header", { name: "Test Character" })).toBeTruthy();
  });
});

describe("a character's sheet", () => {
  it("opens from a link with a name written out, the menu underneath, and remembers it", async () => {
    api();
    await renderApp(`${HUB}/Test%20Character`);
    expect(await screen.findByRole("header", { name: "Test Character" })).toBeTruthy();
    expect(screen.getByText("Level 37 Gnome Warlock · item level 28")).toBeTruthy();
    for (const chip of ["Alliance", "PvP", "<Test Guild>"]) expect(within(screen.getByTestId(CHARACTER_TEST_IDS.chips)).getByText(chip)).toBeTruthy();
    expect(screen.getByText(/^From their last log out, /)).toBeTruthy();
    expect(readStored(RECENT_CHARACTERS_STORAGE_KEY, (raw) => raw as string[], [])).toEqual(["test-character"]);
    await act(async () => router.back());
    expect(await screen.findByTestId("wow-menu")).toBeTruthy();
  });

  it("stands in with blocks laid out like the loaded sheet", async () => {
    api({ [ASK]: never });
    await renderApp(SHEET);
    await screen.findByRole("progressbar", { name: CHARACTER_MESSAGES.loadingSheet });
    const blocks = ["render", "name", "line", "chips", "use", "gear", "slot", "stats", "summary", "statTabs", "tabLines", "resistances", ...CHARACTER_SECTION_IDS] as const;
    for (const block of blocks) expect(screen.getAllByTestId(CHARACTER_TEST_IDS[block], HIDDEN).length).toBeGreaterThan(0);
    store.dispatch(baseApi.util.resetApiState());
    api();
    await act(async () => router.replace(SHEET));
    await screen.findByRole("header", { name: "Test Character" });
    for (const block of blocks) expect(screen.getAllByTestId(CHARACTER_TEST_IDS[block], HIDDEN).length).toBeGreaterThan(0);
  });

  it("sizes the placeholder's lines by unseen lines of the sheet's own text, so they match at any text size", async () => {
    api({ [ASK]: never });
    await renderApp(SHEET);
    await screen.findByRole("progressbar", { name: CHARACTER_MESSAGES.loadingSheet });
    const sized = [CHARACTER_TEST_IDS.name, CHARACTER_TEST_IDS.line].map((id) => {
      expect(screen.getByTestId(id, HIDDEN)).toHaveStyle({ height: "100%" });
      const sizer = screen.getByTestId(`${id}-size`, HIDDEN);
      // Left to scale with the phone's text size, as the sheet's text is.
      expect(sizer.props.allowFontScaling).not.toBe(false);
      return [id, StyleSheet.flatten(sizer.props.style).fontSize] as const;
    });
    store.dispatch(baseApi.util.resetApiState());
    api();
    await act(async () => router.replace(SHEET));
    await screen.findByRole("header", { name: "Test Character" });
    for (const [id, fontSize] of sized) expect(screen.getByTestId(id)).toHaveStyle({ fontSize });
  });

  it.each([
    [429, CHARACTER_RATE_LIMITED_MESSAGE],
    [502, CHARACTER_UPSTREAM_MESSAGE],
  ])("offers to try again after a %i", async (status, message) => {
    let attempts = 0;
    api({ [ASK]: () => (++attempts === 1 ? { status, data: null } : { status: 200, data: testCharacter() }) });
    await renderApp(SHEET);
    expect(await screen.findByText(message)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("header", { name: "Test Character" })).toBeTruthy();
  });

  it("says the lookup failed, rather than waiting for ever, when the answer is for another name", async () => {
    api({ [ASK]: ok(testCharacter({ slug: "someone-else" })) });
    await renderApp(SHEET);
    expect(await screen.findByText(CHARACTER_UPSTREAM_MESSAGE)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.queryByRole("progressbar", { name: CHARACTER_MESSAGES.loadingSheet })).toBeNull();
  });

  it("reads a guild out by name, not in the game's angle brackets, and leaves any guild but the site's own as text", async () => {
    api({ [ASK]: ok(testCharacter({ guild: "Other Guild", guild_slug: "other-guild" })) });
    await renderApp(SHEET);
    expect(await screen.findByLabelText("Guild Other Guild")).toBeTruthy();
    expect(screen.getByText("<Other Guild>")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /see its members/ })).toBeNull();
  });

  it("opens the site's guild from the guild badge, naming this character", async () => {
    api({ [`GET /wow/guilds/${GUILD_SLUG}`]: ok(testGuild()) });
    await renderApp(SHEET);
    await fireEvent.press(await screen.findByRole("button", { name: "Guild Test Guild: see its members" }));
    expect(await screen.findByTestId(GUILD_HOME_TEST_IDS.home)).toBeTruthy();
    expect(screen).toHavePathname(GUILD_PAGE_PATH);
    expect(screen).toHaveSearchParams({ me: "test-character", slug: "test-character" });
    await act(async () => router.back());
    expect(screen.getByTestId(CHARACTER_TEST_IDS.sheet)).toBeTruthy();
  });

  it("offers to try again with no connection", async () => {
    api({ [ASK]: () => Promise.reject(new Error("offline")) });
    await renderApp(SHEET);
    expect(await screen.findByText(CHARACTER_NO_RESPONSE_MESSAGE)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("goes back to the hub from a name Blizzard no longer has", async () => {
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["test-character"]);
    api({ [ASK]: fail(404) });
    await renderApp(HUB);
    await fireEvent.press(screen.getByRole("button", { name: "Test Character" }));
    expect(await screen.findByText(CHARACTER_NOT_FOUND_MESSAGE)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_MESSAGES.lookUpAnother }));
    expect(screen.getByTestId(CHARACTER_TEST_IDS.hub)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it.each([
    ["a name Blizzard doesn't have", SHEET, CHARACTER_NOT_FOUND_MESSAGE, 1],
    ["a link that is no name", `${HUB}/x`, CHARACTER_BAD_NAME_MESSAGE, 0],
  ])("puts the hub in place of %s opened from a link", async (_what, url, message, asked) => {
    const sent = api({ [ASK]: fail(404) });
    await renderApp(url);
    expect(await screen.findByText(message)).toBeTruthy();
    expect(lookups(sent)).toHaveLength(asked);
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_MESSAGES.lookUpAnother }));
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.hub)).toBeTruthy();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.sheet)).toBeNull();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("keeps the sheet, and says it is the last loaded, when a pull to refresh fails", async () => {
    let attempts = 0;
    api({ [ASK]: () => (++attempts === 1 ? { status: 200, data: testCharacter() } : { status: 502, data: null }) });
    await renderApp(SHEET);
    await screen.findByRole("header", { name: "Test Character" });
    await refresh();
    expect(await screen.findByText(/last loaded/i)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Test Character" })).toBeTruthy();
  });

  it("sets MGA's pages to the character, says so, and shows it in use", async () => {
    api();
    await renderApp(SHEET);
    await fireEvent.press(await screen.findByRole("button", { name: CHARACTER_COPY.useForPages }));
    expect(savedSettings()).toMatchObject({ characterSlug: "test-character", classId: "warlock", faction: FACTION.alliance, level: 37 });
    expect(screen.getByText(CHARACTER_MESSAGES.nowUses("Test Character"))).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(CHARACTER_MESSAGES.nowUses("Test Character"));
    expect(screen.getByText(CHARACTER_COPY.usedByPages)).toBeTruthy();
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.useForPages })).toBeNull();
  });

  it("keeps the saved level on the selected character's from any WoW page", async () => {
    saveSelected(12);
    api();
    await renderApp("/wow-forever/classes");
    await act(async () => jest.advanceTimersByTimeAsync(10));
    expect(savedSettings()).toMatchObject({ level: 37 });
  });

  it("says on the phone only what the phone does with the character", () => {
    const missing = COMPANION_GAMES[WOW_FOREVER_SLUG].features.filter((feature) => !PHONE_WOW_PAGES.has(feature.path));
    // Page titles as the menu writes them, and the website note's names for pages.
    const named = [...missing.map((feature) => feature.title), "map", "gear", "food", "trainer", "Auction"];
    expect(named.filter((word) => new RegExp(`\\b${word}\\b`).test(CHARACTER_COPY.usePhoneNote))).toEqual([]);
  });

  it("says when there is no picture, and no stats", async () => {
    api({ [ASK]: ok(testCharacter({ has_render: false, stats: null, equipped_item_level: null })) });
    await renderApp(SHEET);
    expect(await screen.findByText(CHARACTER_COPY.noRender)).toBeTruthy();
    expect(screen.getByText(CHARACTER_COPY.noStats)).toBeTruthy();
    expect(screen.getByText("Level 37 Gnome Warlock")).toBeTruthy();
  });

  it("asks the app's own server for the picture", async () => {
    api();
    await renderApp(SHEET);
    const picture = await screen.findByLabelText(PICTURE);
    expect(JSON.stringify(picture.props.source)).toContain("/api/wow/characters/test-character/render.png");
    // A copy filed anew every few minutes would pile up on disk.
    expect(picture.props.cachePolicy).toBe("memory");
  });

  it.each([testCharacter().last_login, null])(
    "keeps a picture no longer than the server does, since it may be older than the log out it came with (%s)",
    async (lastLogin) => {
      jest.setSystemTime(new Date("2026-12-05T12:00:00Z"));
      api({ [ASK]: ok(testCharacter({ last_login: lastLogin })) });
      await renderApp(SHEET);
      await screen.findByLabelText(PICTURE);
      const kept = () => JSON.stringify(screen.getByLabelText(PICTURE).props.source);
      const first = kept();
      jest.setSystemTime(new Date("2026-12-05T12:01:00Z"));
      await refresh();
      expect(kept()).toBe(first);
      jest.setSystemTime(new Date("2026-12-05T12:06:00Z"));
      await refresh();
      expect(kept()).not.toBe(first);
    },
  );

  it("says a picture couldn't load, and tries it again with the next answer", async () => {
    api();
    await renderApp(SHEET);
    await fireEvent(await screen.findByLabelText(PICTURE), "error", { nativeEvent: { error: "no connection" } });
    expect(screen.getByText(CHARACTER_MESSAGES.pictureFailed)).toBeTruthy();
    expect(screen.queryByLabelText(PICTURE)).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    await refresh();
    expect(screen.getByLabelText(PICTURE)).toBeTruthy();
  });
});

describe("the gear", () => {
  it("says no item level for an item Blizzard gives none: row, screen reader or tooltip", async () => {
    api({ [ASK]: ok(testCharacter({ items: testCharacter().items.map((each) => ({ ...each, item_level: 0 })) })) });
    await renderApp(SHEET);
    const row = await screen.findByRole("button", { name: "Rare, Rod of the Sleepwalker, Main hand, +11 Intellect, +14 Shadow Damage" });
    expect(screen.queryByText(/ilvl/)).toBeNull();
    await fireEvent.press(row);
    expect(within(screen.getByTestId(CHARACTER_TEST_IDS.details)).queryByText(/item level/i)).toBeNull();
  });

  it("lists the sockets in paper-doll order, empty ones saying why", async () => {
    api();
    await renderApp(SHEET);
    await screen.findByRole("header", { name: "Test Character" });
    const slots = within(screen.getByTestId(CHARACTER_TEST_IDS.gear)).getAllByTestId(CHARACTER_TEST_IDS.slot);
    // Every socket but the empty ammo pouch.
    expect(slots).toHaveLength(19);
    expect(screen.getByLabelText("Neck: Empty")).toBeTruthy();
    expect(screen.getByLabelText("Off hand: Two-hand weapon equipped")).toBeTruthy();
    expect(screen.getByText("Repair soon")).toBeTruthy();
  });

  it("opens an item's tooltip in place, its quality in words", async () => {
    api();
    await renderApp(SHEET);
    const row = await screen.findByRole("button", { name: /^Rare, Rod of the Sleepwalker, Main hand, Item level 32, \+11 Intellect, \+14 Shadow Damage$/ });
    expect(row).toBeCollapsed();
    expect(screen.queryByText("54 - 81 Damage")).toBeNull();
    await fireEvent.press(row);
    expect(row).toBeExpanded();
    const details = within(screen.getByTestId(CHARACTER_TEST_IDS.details));
    for (const line of ["Rare", "Binds when picked up", "Two-Hand · Staff", "54 - 81 Damage", "Speed 3.40", "Item level 32"]) {
      expect(details.getByText(line)).toBeTruthy();
    }
    await fireEvent.press(row);
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.details)).toBeNull();
  });

  it("links an opened item to its page, and Back finds the row still open", async () => {
    api();
    await renderApp(SHEET);
    const row = await screen.findByRole("button", { name: /^Rare, Rod of the Sleepwalker, Main hand/ });
    expect(screen.queryByRole("link", { name: ITEM_MESSAGES.seeHowToGet })).toBeNull();
    await fireEvent.press(row);
    await fireEvent.press(within(screen.getByTestId(CHARACTER_TEST_IDS.details)).getByRole("link", { name: ITEM_MESSAGES.seeHowToGet }));
    expect(screen).toHavePathname("/wow-forever/items/1155");
    await act(async () => router.back());
    expect(screen).toHavePathname(SHEET);
    expect(row).toBeExpanded();
    expect(screen.getByTestId(CHARACTER_TEST_IDS.details)).toBeTruthy();
  });

  it("lands on Item not found, with Back to the open row, for gear the bundled item data doesn't have", async () => {
    const [head, ...rest] = testCharacter().items;
    api({ [ASK]: ok(testCharacter({ items: [{ ...head, item_id: 99999999 }, ...rest] })) });
    await renderApp(SHEET);
    const row = await screen.findByRole("button", { name: /^Uncommon, Dread Mage Hat/ });
    await fireEvent.press(row);
    await fireEvent.press(screen.getByRole("link", { name: ITEM_MESSAGES.seeHowToGet }));
    expect(await screen.findByText(ITEM_PAGE_COPY.notFoundTitle)).toBeTruthy();
    await act(async () => router.back());
    expect(row).toBeExpanded();
  });

  it("draws empty frames until the icon map arrives, then the icons", async () => {
    let arrive: () => void = () => {};
    const real = jest.requireActual<typeof import("@mygamingassistant/api-client/wow/data/icons/loadWowIconFile")>("@mygamingassistant/api-client/wow/data/icons/loadWowIconFile");
    jest.mocked(loadWowIconFile).mockImplementationOnce(() => new Promise((resolve) => (arrive = () => resolve(real.loadWowIconFile()))));
    api();
    await renderApp(SHEET);
    await screen.findByRole("header", { name: "Test Character" });
    expect(screen.queryAllByTestId("game-icon", HIDDEN)).toHaveLength(0);
    await act(async () => arrive());
    expect((await screen.findAllByTestId("game-icon", HIDDEN)).length).toBeGreaterThan(0);
  });
});

describe("the stats", () => {
  it("lets a resistance take the width of its name, so large text wraps whole schools instead of splitting words", async () => {
    api();
    await renderApp(SHEET);
    const school = await screen.findByLabelText("Shadow resistance, 10");
    const style = StyleSheet.flatten(school.props.style);
    expect(style.minWidth).toBe(CHARACTER_RESISTANCE_MIN_WIDTH);
    expect(style.flexBasis).toBeUndefined();
  });

  it("opens on the class's tab, shows what gear adds, and remembers a pick", async () => {
    api();
    await renderApp(SHEET);
    expect(await screen.findByRole("tab", { name: "Spell", selected: true })).toBeTruthy();
    expect(screen.getByLabelText("Agility, 41, +3 from gear, talents and buffs")).toBeTruthy();
    expect(screen.getByLabelText(/^Shadow damage, \d+, \+14/)).toBeTruthy();
    expect(screen.getByLabelText("Healing, 12")).toBeTruthy();
    expect(screen.getByLabelText("Shadow resistance, 10")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Defenses" }));
    expect(screen.getByLabelText(/^Armor, 312/)).toBeTruthy();
    expect(screen.queryByLabelText("Healing, 12")).toBeNull();
    await act(async () => router.replace("/wow-forever/classes"));
    await act(async () => router.replace(SHEET));
    expect(await screen.findByRole("tab", { name: "Defenses", selected: true })).toBeTruthy();
  });
});
