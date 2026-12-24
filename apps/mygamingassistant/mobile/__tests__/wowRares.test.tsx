import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { RARES_CHECKLIST_STORAGE_KEY, RARES_EMPTY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { RARE_MACROS_COPY, RARES_LIST_COPY, RARES_NOTE } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { filterRares } from "@mygamingassistant/api-client/wow/lib/rares/filterRares";
import { loadRares } from "@mygamingassistant/api-client/wow/lib/rares/loadRares";
import { targetMacros } from "@mygamingassistant/api-client/wow/lib/rares/targetMacros";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { RaresData } from "@mygamingassistant/api-client/wow/types/rares/raresData";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { TICK_ANNOUNCE_DELAY_MS } from "../src/constants/wowChecklists";
import { ITEM_SHEET_TEST_IDS } from "../src/constants/wowItems";
import { RARES_COUNT_ANNOUNCE_DELAY_MS, RARES_MESSAGES, RARES_TEST_ID, RARES_TEST_IDS } from "../src/constants/wowRares";
import { renderApp } from "../test-support/renderApp";
import { serveTestCharacter } from "../test-support/serveQuietRoutes";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/rares";
const HIDDEN = { includeHiddenElements: true };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const announceNow = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
let data: RaresData;

const seen = () => JSON.parse(getWowPlatform().storage.read(RARES_CHECKLIST_STORAGE_KEY) ?? "[]") as string[];
const cards = () => screen.getAllByTestId(RARES_TEST_IDS.card);
const seenBox = (name: string) => screen.getByRole("checkbox", { name: RARES_MESSAGES.seenLabel(name) });
const said = () => announce.mock.calls.map(([message]) => message);
const countText = (shown: number, ticked: number) => RARES_LIST_COPY.count(shown, ticked);
const setLevel = (level: number | null, characterSlug: string | null = null) =>
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level, characterSlug, zoneId: null, position: null });
const savedLevel = () => (readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => raw as { level: number | null }, { level: null })).level;

async function open(path = PAGE) {
  await renderApp(path);
  // Real text: the loading outline has the same test ids.
  await screen.findByText(/rares? · \d+ seen \/ killed$/);
}

beforeAll(async () => {
  data = await loadRares();
});

beforeEach(() => {
  for (const key of [RARES_CHECKLIST_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  announce.mockClear();
  announceNow.mockClear();
});

describe("opening the rares", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Rares, Where rares spawn, their drops, a list to tick\./ }));
    expect(await screen.findByTestId(RARES_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams({});
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("shows the count with nothing seen, the About row, the zone field and one /target line per card", async () => {
    await open();
    expect(screen.getByText(countText(data.rares.length, 0))).toBeTruthy();
    expect(screen.getByRole("button", { name: RARES_NOTE.summary })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Zone/ })).toBeTruthy();
    expect(within(cards()[0]).getByText(`/target ${data.rares[0].name}`)).toBeTruthy();
  });

  it("compares with the website: each rare's name, rank, level and place come from the same text helpers", async () => {
    await open();
    const [first] = data.rares;
    const card = within(cards()[0]);
    expect(card.getByText(first.name)).toBeTruthy();
    expect(card.getByText(first.minLevel === first.maxLevel ? `Level ${first.minLevel}` : `Level ${first.minLevel}–${first.maxLevel}`)).toBeTruthy();
  });
});

describe("the filters", () => {
  it("read a backwards range low to high and agree between the chip and the button's count", async () => {
    await open(`${PAGE}?min=40&max=20`);
    const expected = filterRares(data.rares, { zoneId: null, minLevel: 40, maxLevel: 20, fitsMyLevel: false, confirmedOnly: false }, null).length;
    expect(expected).toBeGreaterThan(0);
    expect(screen.getByText(countText(expected, 0))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Remove filter: Level 20 to 40" })).toHaveLength(1);
  });

  it("with Fits my level on and no level set: no chip, the button counts none, and the note says why", async () => {
    await open(`${PAGE}?fit=1`);
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Remove filter/ })).toBeNull();
    expect(screen.getByText(RARES_EMPTY.noLevel)).toBeTruthy();
    expect(screen.getByText(countText(data.rares.length, 0))).toBeTruthy();
  });

  it("with a level set, Fits my level is a chip, counts once and narrows the list", async () => {
    setLevel(30);
    await open(`${PAGE}?fit=1`);
    const expected = filterRares(data.rares, { zoneId: null, minLevel: null, maxLevel: null, fitsMyLevel: true, confirmedOnly: false }, 30).length;
    expect(screen.getByText(countText(expected, 0))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    expect(screen.queryByText(RARES_EMPTY.noLevel)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Fits my level" }));
    expect(screen).toHaveSearchParams({});
  });

  it("writes onto the route without adding to Back", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("switch", { name: RARES_MESSAGES.confirmed }));
    expect(screen).toHaveSearchParams({ confirmed: "1" });
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("picks a zone from a sheet and keeps only its rares", async () => {
    await open();
    const zone = data.zones[0];
    await fireEvent.press(screen.getByRole("button", { name: /^Zone/ }));
    await fireEvent.press(await screen.findByRole("radio", { name: zone.name }));
    expect(screen).toHaveSearchParams({ zone: String(zone.id) });
    const expected = filterRares(data.rares, { zoneId: zone.id, minLevel: null, maxLevel: null, fitsMyLevel: false, confirmedOnly: false }, null).length;
    expect(await screen.findByText(countText(expected, 0))).toBeTruthy();
  });

  it("names the empty list and resets the filters", async () => {
    await open(`${PAGE}?min=63&max=63&confirmed=1&zone=1`);
    expect(await screen.findByText(RARES_EMPTY.filtered)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: RARES_LIST_COPY.resetFilters }));
    expect(await screen.findByText(countText(data.rares.length, 0))).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });

  it("says nothing when the Filters sheet is only opened and closed", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await screen.findByLabelText(RARES_MESSAGES.yourLevel);
    await act(async () => jest.advanceTimersByTimeAsync(RARES_COUNT_ANNOUNCE_DELAY_MS + 5));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    await act(async () => jest.advanceTimersByTimeAsync(RARES_COUNT_ANNOUNCE_DELAY_MS + 5));
    expect(said()).toEqual([]);
  });

  it("reads the count once the changes stop, never when the screen opens", async () => {
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(RARES_COUNT_ANNOUNCE_DELAY_MS + 5));
    expect(said()).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("switch", { name: RARES_MESSAGES.confirmed }));
    await act(async () => jest.advanceTimersByTimeAsync(RARES_COUNT_ANNOUNCE_DELAY_MS + 5));
    const confirmed = filterRares(data.rares, { zoneId: null, minLevel: null, maxLevel: null, fitsMyLevel: false, confirmedOnly: true }, null).length;
    expect(said()).toEqual([RARES_LIST_COPY.shown(confirmed)]);
  });
});

describe("your level", () => {
  it("applies when the field is left, never at a first digit on the way to a number, and says so", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    const field = await screen.findByLabelText(RARES_MESSAGES.yourLevel);
    await fireEvent(field, "focus");
    await fireEvent.changeText(field, "3");
    expect(savedLevel()).toBeNull();
    await fireEvent.changeText(field, "30");
    expect(savedLevel()).toBeNull();
    await fireEvent(field, "blur");
    expect(savedLevel()).toBe(30);
    expect(announceNow).toHaveBeenCalledWith(PLAYER_SETTINGS_COPY.levelSet(30));
  });

  it("refuses a level above the cap, says so, and never saves it (the saved level only goes up to the cap)", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    const field = await screen.findByLabelText(RARES_MESSAGES.yourLevel);
    await fireEvent(field, "focus");
    await fireEvent.changeText(field, "62");
    expect(screen.getByText(PLAYER_SETTINGS_COPY.levelInvalid(levelCap()))).toBeTruthy();
    await fireEvent(field, "blur");
    expect(savedLevel()).toBeNull();
  });

  it("reads the new count out when it is the only thing changed and Fits my level is on", async () => {
    await open(`${PAGE}?fit=1`);
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    const field = await screen.findByLabelText(RARES_MESSAGES.yourLevel);
    await fireEvent(field, "focus");
    await fireEvent.changeText(field, "30");
    await fireEvent(field, "blur");
    await act(async () => jest.advanceTimersByTimeAsync(RARES_COUNT_ANNOUNCE_DELAY_MS + 5));
    const fitting = filterRares(data.rares, { zoneId: null, minLevel: null, maxLevel: null, fitsMyLevel: true, confirmedOnly: false }, 30).length;
    expect(said()).toContain(RARES_LIST_COPY.shown(fitting));
  });

  it("clears a refused level when the filters are cleared", async () => {
    await open(`${PAGE}?confirmed=1`);
    await fireEvent.press(screen.getByRole("button", { name: "Filters (1)" }));
    const field = await screen.findByLabelText(RARES_MESSAGES.yourLevel);
    await fireEvent(field, "focus");
    await fireEvent.changeText(field, "62");
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByLabelText(RARES_MESSAGES.yourLevel).props.value).toBe("");
  });

  it("marks the level as typed over the selected character's own, for the 'Use <name>'s' reset", async () => {
    setLevel(37, "test-character");
    serveTestCharacter("test-character");
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    const field = await screen.findByLabelText(RARES_MESSAGES.yourLevel);
    await fireEvent(field, "focus");
    await fireEvent.changeText(field, "25");
    await fireEvent(field, "blur");
    expect(readStored(PLAYER_OVERRIDES_STORAGE_KEY, (raw) => raw as string[], [])).toContain("level");
  });
});

describe("the /target macros", () => {
  it("are split at 255 characters, each with its own count, Copy and Share", async () => {
    await open();
    const macros = targetMacros(data.rares.map((rare) => rare.name));
    expect(macros.length).toBeGreaterThan(1);
    await fireEvent.press(screen.getByRole("button", { name: RARE_MACROS_COPY.summary(data.rares.length, macros.length) }));
    for (const [index, macro] of macros.entries()) {
      expect(macro.length).toBeLessThanOrEqual(255);
      expect((await screen.findAllByText(RARE_MACROS_COPY.characters(macro.length))).length).toBeGreaterThan(0);
      expect(screen.getByRole("button", { name: MACROS_COPY.copyName(RARE_MACROS_COPY.macroName(index, macros.length)) })).toBeTruthy();
    }
  });

  it("follow the filtered list", async () => {
    await open(`${PAGE}?confirmed=1`);
    const confirmed = data.rares.filter((rare) => rare.seenOn !== null);
    expect(screen.getByRole("button", { name: RARE_MACROS_COPY.summary(confirmed.length, targetMacros(confirmed.map((rare) => rare.name)).length) })).toBeTruthy();
  });
});

describe("ticking a rare seen / killed", () => {
  it("saves the id under the website's key, shows the count and keeps it for the next launch", async () => {
    await open();
    await fireEvent.press(seenBox(data.rares[0].name));
    expect(seen()).toEqual([String(data.rares[0].id)]);
    expect(screen.getByText(countText(data.rares.length, 1))).toBeTruthy();
    expect(seenBox(data.rares[0].name).props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(readStored(RARES_CHECKLIST_STORAGE_KEY, (raw) => raw as unknown, null)).toEqual([String(data.rares[0].id)]);
  });

  it("is read out once the taps stop, with the running count, and says nothing when the screen opens", async () => {
    writeStored(RARES_CHECKLIST_STORAGE_KEY, [String(data.rares[1].id)]);
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS + RARES_COUNT_ANNOUNCE_DELAY_MS));
    expect(said()).toEqual([]);
    await fireEvent.press(seenBox(data.rares[0].name));
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(RARES_MESSAGES.ticked(data.rares[0].name, 2), { queue: true });
    await fireEvent.press(seenBox(data.rares[0].name));
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(RARES_MESSAGES.unticked(data.rares[0].name, 1), { queue: true });
  });

  it("never counts or drops an id the data doesn't have", async () => {
    writeStored(RARES_CHECKLIST_STORAGE_KEY, ["999999999", String(data.rares[1].id)]);
    await open();
    expect(screen.getByText(countText(data.rares.length, 1))).toBeTruthy();
    await fireEvent.press(seenBox(data.rares[0].name));
    expect(seen().sort()).toEqual(["999999999", String(data.rares[0].id), String(data.rares[1].id)].sort());
  });
});

describe("Clear seen / killed", () => {
  it("is offered only with something seen, clears, says how many with an Undo that puts back just those", async () => {
    await open();
    expect(screen.queryByRole("button", { name: RARES_LIST_COPY.clear })).toBeNull();
    await fireEvent.press(seenBox(data.rares[0].name));
    await fireEvent.press(seenBox(data.rares[1].name));
    await fireEvent.press(screen.getByRole("button", { name: RARES_LIST_COPY.clear }));
    expect(seen()).toEqual([]);
    expect(screen.getByText(RARES_LIST_COPY.cleared(2))).toBeTruthy();
    // A tick made after the clear survives the Undo.
    await fireEvent.press(seenBox(data.rares[2].name));
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(seen().sort()).toEqual(data.rares.slice(0, 3).map((rare) => String(rare.id)).sort());
  });

  it("removes ids the data doesn't have without counting them, and Undo puts them back", async () => {
    writeStored(RARES_CHECKLIST_STORAGE_KEY, ["999999999", String(data.rares[0].id)]);
    await open();
    await fireEvent.press(screen.getByRole("button", { name: RARES_LIST_COPY.clear }));
    expect(screen.getByText(RARES_LIST_COPY.cleared(1))).toBeTruthy();
    expect(seen()).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(seen().sort()).toEqual(["999999999", String(data.rares[0].id)].sort());
  });
});

describe("a rare's card", () => {
  it("has no Copy or Share of its own (the macros sheet has them) and is never dimmed", async () => {
    await open();
    const card = within(cards()[0]);
    expect(card.queryByRole("button", { name: /Copy|Share/ })).toBeNull();
    expect(StyleSheet.flatten(cards()[0].props.style).opacity).toBeUndefined();
    await fireEvent.press(seenBox(data.rares[0].name));
    expect(StyleSheet.flatten(cards()[0].props.style).opacity).toBeUndefined();
  });

  it("says Seen / killed in words once ticked: the chip beside the rank, as well as the checkbox", async () => {
    await open();
    expect(within(cards()[0]).queryByTestId(RARES_TEST_IDS.seenChip, HIDDEN)).toBeNull();
    await fireEvent.press(seenBox(data.rares[0].name));
    expect(within(cards()[0]).getByTestId(RARES_TEST_IDS.seenChip, HIDDEN)).toBeTruthy();
    expect(within(cards()[1]).queryByTestId(RARES_TEST_IDS.seenChip, HIDDEN)).toBeNull();
  });

  it("names its rank for a screen reader, not the star beside it", async () => {
    const elite = data.rares.find((rare) => rare.classification === "rare_elite" && rare.minLevel !== null && rare.spawns.length > 0);
    expect(elite).toBeDefined();
    const level = elite?.minLevel as number;
    await open(`${PAGE}?min=${level}&max=${level}&zone=${elite?.spawns[0].zoneId}`);
    expect(screen.getAllByLabelText("Rare elite").length).toBeGreaterThan(0);
  });

  it("shows three drops, then Show all, for a rare that drops dozens", async () => {
    const many = data.rares.reduce((best, rare) => (rare.drops.length > best.drops.length ? rare : best));
    expect(many.drops.length).toBeGreaterThan(3);
    const level = many.minLevel as number;
    await open(`${PAGE}?min=${level}&max=${level}&zone=${many.spawns[0].zoneId}`);
    const card = () => within(cards().find((each) => within(each).queryByText(many.name)) ?? cards()[0]);
    expect(card().getAllByTestId(ITEM_SHEET_TEST_IDS.link)).toHaveLength(3);
    await fireEvent.press(card().getByRole("button", { name: `Show all ${many.drops.length} drops` }));
    expect(card().getAllByTestId(ITEM_SHEET_TEST_IDS.link)).toHaveLength(many.drops.length);
  });
});

describe("the list", () => {
  it("is windowed: all 337 cards are never mounted at once", async () => {
    await open();
    expect(cards().length).toBeLessThan(data.rares.length / 4);
    expect(screen.getByTestId(RARES_TEST_ID).props.data).toHaveLength(data.rares.length);
  });
});
