import { DOWNRANK_BONUS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/downrank/downrankConfig";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { DOWNRANK_PROVENANCE_DETAIL } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { bestRanks, downrankRows, macroLine } from "@mygamingassistant/api-client/wow/lib/downrank/downrankMath";
import { loadDownrank } from "@mygamingassistant/api-client/wow/lib/downrank/loadDownrank";
import { downrankSuggestions, downrankSuggestionSpeech } from "@mygamingassistant/api-client/wow/lib/downrank/downrankSuggestions";
import { loadSpellbookClass } from "@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { parseSavedDownrankBonus } from "@mygamingassistant/api-client/wow/lib/downrank/parseSavedDownrankBonus";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { DownrankFamily } from "@mygamingassistant/api-client/wow/types/downrank/downrankFamily";
import type { DownrankSettings } from "@mygamingassistant/api-client/wow/types/downrank/downrankSettings";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { AccessibilityInfo, Keyboard, Share } from "react-native";
import { MACRO_TEXT_TEST_ID } from "../src/constants/macroActions";
import { DOWNRANK_ANNOUNCE_DELAY_MS, DOWNRANK_SKELETON_CARDS, DOWNRANK_TEST_IDS } from "../src/constants/wowDownrank";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
// The real loader, which a test can make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/downrank/loadDownrank", () => ({
  loadDownrank: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/downrank/loadDownrank").loadDownrank),
}));

const PAGE = "/wow-forever/downrank";
const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadDownrank);
const clipboard = jest.mocked(Clipboard.setStringAsync);
const share = jest.spyOn(Share, "share");
const dismiss = jest.spyOn(Keyboard, "dismiss");
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let families: readonly DownrankFamily[];

const family = (id: string) => families.find((each) => each.id === id)!;

const settingsFor = (familyId: string, patch: Partial<DownrankSettings> = {}): DownrankSettings => ({
  familyId,
  level: 60,
  bonus: 0,
  talentPct: 0,
  manaPct: 0,
  lowLevelPenalty: true,
  ...patch,
});

/** The `/cast` lines suggested for these settings, from the data the app carries. */
function linesFor(familyId: string, patch: Partial<DownrankSettings> = {}): string[] {
  const { name, ranks } = family(familyId);
  const picks = downrankSuggestions(bestRanks(downrankRows(ranks, settingsFor(familyId, patch))), "healing");
  return picks.map((pick) => macroLine(name, pick.rank));
}

const shownLines = () => within(screen.getByTestId(DOWNRANK_TEST_IDS.suggestions)).getAllByTestId(MACRO_TEXT_TEST_ID).map((each) => each.props.children as string);

async function open(query = "") {
  await renderApp(`${PAGE}${query}`);
  await screen.findByTestId(DOWNRANK_TEST_IDS.suggestions);
}

const heading = (name: string) => screen.getByRole("header", { name: `${name} ranks` });

async function pick(field: RegExp, choice: string) {
  await fireEvent.press(screen.getByRole("button", { name: field }));
  await fireEvent.press(screen.getByRole("radio", { name: choice }));
}

const level = () => screen.getByLabelText(/^Your level/);
const healing = () => screen.getByLabelText(/^\+Healing/);

async function type(field: () => ReturnType<typeof level>, ...texts: string[]) {
  await fireEvent(field(), "focus");
  for (const text of texts) await fireEvent.changeText(field(), text);
}

const leave = (field: () => ReturnType<typeof level>) => fireEvent(field(), "blur");
const moreOptions = () => screen.getByRole("button", { name: "More options" });

beforeAll(async () => {
  families = await jest.requireActual("@mygamingassistant/api-client/wow/lib/downrank/loadDownrank").loadDownrank();
});

beforeEach(() => {
  getWowPlatform().storage.remove(DOWNRANK_BONUS_STORAGE_KEY);
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  clipboard.mockClear();
  share.mockReset();
  share.mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
  dismiss.mockClear();
  announce.mockClear();
});

describe("the ways into the downrank calculator", () => {
  it("opens from the menu on the saved player's class, and Back returns there however much was changed", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: "Downrank calculator, The best rank per mana and per second." }));
    expect(screen).toHavePathname(PAGE);
    expect(await screen.findByRole("button", { name: "Class, Warlock" })).toBeTruthy();
    await pick(/^Class, /, "Priest");
    await pick(/^Spell, /, "Greater Heal");
    expect(screen).toHaveSearchParams({ spell: "priest-greater-heal", lvl: "60", bonus: "0" });
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("opens a class's first spell from its class page, and Back returns to the class", async () => {
    await renderApp("/wow-forever/classes/mage");
    await fireEvent.press(await screen.findByRole("button", { name: /^Downrank calculator/ }));
    expect(await screen.findByRole("button", { name: "Class, Mage" })).toBeTruthy();
    expect(heading("Frostbolt")).toBeTruthy();
    await act(async () => router.back());
    expect(screen).toHavePathname("/wow-forever/classes/mage");
  });

  it("isn't offered on a class with nothing to heal or cast", async () => {
    await renderApp("/wow-forever/classes/warrior");
    await screen.findByRole("button", { name: /^Warrior spellbook/ });
    expect(screen.queryByRole("button", { name: /^Downrank calculator/ })).toBeNull();
  });

  it("opens a spell from its spellbook card, and Back returns to the spellbook as it was", async () => {
    const book = await loadSpellbookClass("priest");
    const spell = book.spells.find((each) => each.downrank === "priest-greater-heal")!;
    await renderApp(`/wow-forever/spellbook/priest?q=${encodeURIComponent(spell.name)}&lvl=60`);
    await fireEvent.press(await screen.findByRole("link", { name: "Which rank to cast? Downrank calculator" }));
    expect(await screen.findByRole("button", { name: "Spell, Greater Heal" })).toBeTruthy();
    await act(async () => router.back());
    expect(screen).toHaveSearchParams({ class: "priest", q: spell.name, lvl: "60" });
  });

  it("opens on a linked spell and settings, with the menu underneath", async () => {
    await open("?spell=priest-heal&lvl=22&bonus=300");
    expect(screen.getByDisplayValue("22")).toBeTruthy();
    expect(screen.getByDisplayValue("300")).toBeTruthy();
    expect(shownLines()).toEqual(linesFor("priest-heal", { level: 22, bonus: 300 }));
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("takes class and level from the saved player when the address names neither", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "druid", zoneId: null, level: 33, position: null, characterSlug: null });
    await open();
    expect(screen.getByRole("button", { name: "Class, Druid" })).toBeTruthy();
    expect(screen.getByDisplayValue("33")).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });
});

describe("loading the downrank calculator", () => {
  const BLOCKS = [DOWNRANK_TEST_IDS.inputs, DOWNRANK_TEST_IDS.suggestions, DOWNRANK_TEST_IDS.heading, DOWNRANK_TEST_IDS.card, DOWNRANK_TEST_IDS.formula];

  it("outlines the same blocks the loaded screen has", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    expect(screen.getByRole("progressbar", { name: "Loading the calculator" })).toBeTruthy();
    for (const block of BLOCKS) expect(screen.getAllByTestId(block, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId(DOWNRANK_TEST_IDS.card, HIDDEN)).toHaveLength(DOWNRANK_SKELETON_CARDS);
  });

  it("outlines the hint under the suggestions and the lines under each rank's figures", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    const [suggestions] = screen.getAllByTestId(DOWNRANK_TEST_IDS.suggestions, HIDDEN);
    expect(within(suggestions).getAllByTestId(DOWNRANK_TEST_IDS.hintLine, HIDDEN)).toHaveLength(2);
    // Base, Cast and From your bonus.
    for (const card of screen.getAllByTestId(DOWNRANK_TEST_IDS.card, HIDDEN)) {
      expect(within(card).getAllByTestId(DOWNRANK_TEST_IDS.detailLine, HIDDEN)).toHaveLength(3);
    }
  });

  it("has those blocks once loaded", async () => {
    await open("?spell=priest-heal");
    expect(screen.queryByRole("progressbar")).toBeNull();
    for (const block of BLOCKS) expect(screen.getAllByTestId(block).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId(DOWNRANK_TEST_IDS.card)).toHaveLength(family("priest-heal").ranks.length);
  });

  it("says when it can't load, and tries again in place", async () => {
    load.mockClear();
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(PAGE);
    expect(await screen.findByText(DOWNRANK_COPY.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId(DOWNRANK_TEST_IDS.suggestions)).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("the downrank inputs", () => {
  it("keeps a class's spell when the same class is picked again", async () => {
    await open("?spell=priest-greater-heal");
    await pick(/^Class, /, "Priest");
    expect(screen.getByRole("button", { name: "Spell, Greater Heal" })).toBeTruthy();
  });

  it("puts the keyboard away before a sheet of choices covers it", async () => {
    await open("?spell=priest-heal");
    for (const field of [/^Class, /, /^Spell, /]) {
      dismiss.mockClear();
      await fireEvent.press(screen.getByRole("button", { name: field }));
      expect(dismiss).toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    }
  });

  it("holds a linked level to the cap", async () => {
    await open("?spell=priest-heal&lvl=99");
    expect(screen.getByDisplayValue("60")).toBeTruthy();
  });

  it("works the ranks out again as a level is typed", async () => {
    await open("?spell=priest-heal&lvl=60");
    await type(level, "2", "22");
    expect(screen).toHaveSearchParams({ spell: "priest-heal", lvl: "22", bonus: "0" });
    expect(shownLines()).toEqual(linesFor("priest-heal", { level: 22 }));
  });

  it("doesn't leave a first digit applied as a level it refuses", async () => {
    await open("?spell=priest-heal&lvl=40");
    await type(level, "6", "65");
    expect(screen.getByText("Enter a whole number from 1 to 60.")).toBeTruthy();
    expect(screen).toHaveSearchParams({ spell: "priest-heal", lvl: "40", bonus: "0" });
    expect(shownLines()).toEqual(linesFor("priest-heal", { level: 40 }));
    await leave(level);
    expect(screen.getByDisplayValue("40")).toBeTruthy();
  });

  it("goes back to the level in use when the field is emptied, not to a digit left on the way", async () => {
    await open("?spell=priest-heal&lvl=40");
    await type(level, "4", "");
    expect(screen).toHaveSearchParams({ spell: "priest-heal", lvl: "40", bonus: "0" });
    await leave(level);
    expect(screen.getByDisplayValue("40")).toBeTruthy();
  });

  it("remembers the bonus for heals and for damage apart, across visits", async () => {
    await open("?spell=priest-heal");
    await type(healing, "6", "60", "600");
    await leave(healing);
    await pick(/^Class, /, "Mage");
    expect(screen.getByLabelText(/^\+Spell damage/).props.value).toBe("0");
    await fireEvent.changeText(screen.getByLabelText(/^\+Spell damage/), "250");
    await screen.unmount();
    await open("?class=priest");
    expect(healing().props.value).toBe("600");
    await pick(/^Class, /, "Mage");
    expect(screen.getByLabelText(/^\+Spell damage/).props.value).toBe("250");
  });

  it("keeps the saved bonus when the typed one is refused", async () => {
    writeStored(DOWNRANK_BONUS_STORAGE_KEY, { heal: 500 });
    await open("?spell=priest-heal");
    await type(healing, "2", "25", "250", "2500");
    await leave(healing);
    expect(healing().props.value).toBe("500");
    expect(readStored(DOWNRANK_BONUS_STORAGE_KEY, parseSavedDownrankBonus, {})).toEqual({ heal: 500 });
  });

  it("counts an emptied bonus as none, and lets another be typed", async () => {
    await open("?spell=priest-heal&bonus=300");
    await type(healing, "");
    expect(healing().props.value).toBe("");
    expect(screen).toHaveSearchParams({ spell: "priest-heal", lvl: "60", bonus: "0" });
    await fireEvent.changeText(healing(), "45");
    expect(screen).toHaveSearchParams({ spell: "priest-heal", lvl: "60", bonus: "45" });
  });

  it("folds the options most people leave alone", async () => {
    await open("?spell=priest-heal");
    expect(moreOptions().props.accessibilityState).toEqual({ expanded: false });
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it.each(["tal=10", "mana=5", "p20=0"])("opens them when a link sets %s", async (setting) => {
    await open(`?spell=priest-heal&${setting}`);
    expect(moreOptions().props.accessibilityState).toEqual({ expanded: true });
  });

  it("opens them for a link that sets one while the screen is up, and leaves them open once it's put back", async () => {
    await open("?spell=priest-heal");
    await act(async () => router.setParams({ p20: "0" }));
    expect(moreOptions().props.accessibilityState).toEqual({ expanded: true });
    await fireEvent.press(screen.getByRole("switch", { name: DOWNRANK_COPY.penaltyLabel }));
    expect(moreOptions().props.accessibilityState).toEqual({ expanded: true });
  });

  it("writes talents and the penalty switch to the address", async () => {
    await open("?spell=priest-heal&lvl=60");
    await fireEvent.press(moreOptions());
    await fireEvent.changeText(screen.getByLabelText("% more healing from talents"), "10");
    await fireEvent.changeText(screen.getByLabelText("% less mana from talents"), "5");
    await fireEvent.press(screen.getByRole("switch", { name: DOWNRANK_COPY.penaltyLabel }));
    expect(screen).toHaveSearchParams({ spell: "priest-heal", lvl: "60", bonus: "0", tal: "10", mana: "5", p20: "0" });
    expect(shownLines()).toEqual(linesFor("priest-heal", { talentPct: 10, manaPct: 5, lowLevelPenalty: false }));
  });

  it("explains the unconfirmed penalty from its tag, with the keyboard put away", async () => {
    await open("?spell=priest-heal&p20=0");
    dismiss.mockClear();
    await fireEvent.press(screen.getByRole("button", { name: "Unconfirmed: what this means" }));
    expect(dismiss).toHaveBeenCalled();
    expect(screen.getByText(DOWNRANK_PROVENANCE_DETAIL.lowLevel)).toBeTruthy();
  });
});

describe("the downrank results", () => {
  it("copies and shares a suggested rank's line", async () => {
    await open("?spell=priest-greater-heal&lvl=60&bonus=600");
    const [first] = linesFor("priest-greater-heal", { bonus: 600 });
    const title = first.replace("/cast ", "").replace("(", " ").replace(")", "");
    expect(shownLines()).toEqual(linesFor("priest-greater-heal", { bonus: 600 }));
    await fireEvent.press(screen.getByRole("button", { name: `Copy macro: ${title}` }));
    expect(clipboard).toHaveBeenCalledWith(first);
    expect(await screen.findByText(`Copied "${title}"`)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: `Share macro: ${title}` }));
    expect(share).toHaveBeenCalledWith({ message: first });
  });

  it("marks the best ranks in words, and ranks above the level with where they're learned", async () => {
    await open("?spell=priest-greater-heal&lvl=50&bonus=0");
    const { ranks } = family("priest-greater-heal");
    const above = ranks.find((rank) => rank.level > 50)!;
    expect(screen.getByText(new RegExp(`^Learn at ${above.level}`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`^Learned at ${ranks[0].level}`))).toBeTruthy();
    expect(screen.getByText(DOWNRANK_COPY.mostPerManaChip)).toBeTruthy();
    expect(screen.getByText(DOWNRANK_COPY.mostPerSecondChip)).toBeTruthy();
  });

  it("says when the spell is learned while no rank can be", async () => {
    await open("?spell=priest-greater-heal&lvl=10");
    const { ranks } = family("priest-greater-heal");
    expect(screen.getByText(`You learn Greater Heal at level ${ranks[0].level}.`)).toBeTruthy();
    expect(within(screen.getByTestId(DOWNRANK_TEST_IDS.suggestions)).queryByRole("button")).toBeNull();
  });

  it("reads out the new suggestion only once the typing stops", async () => {
    await open("?spell=priest-heal&lvl=60");
    await act(async () => jest.advanceTimersByTimeAsync(DOWNRANK_ANNOUNCE_DELAY_MS));
    expect(announce).not.toHaveBeenCalled();
    await type(level, "2", "22");
    expect(announce).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTimeAsync(DOWNRANK_ANNOUNCE_DELAY_MS));
    const rows = downrankRows(family("priest-heal").ranks, settingsFor("priest-heal", { level: 22 }));
    const speech = downrankSuggestionSpeech("Heal", downrankSuggestions(bestRanks(rows), "healing"), family("priest-heal").ranks[0].level);
    expect(announce.mock.calls).toEqual([[speech, { queue: true }]]);
  });

  it("explains how it's worked out in a sheet, each part with its source", async () => {
    await open("?spell=priest-heal");
    await fireEvent.press(screen.getByRole("button", { name: "How it's worked out" }));
    expect(screen.getByText(`• ${DOWNRANK_COPY.formulaShare("healing")}`)).toBeTruthy();
    expect(screen.getByText(`• ${DOWNRANK_COPY.formulaPerSecond("healing")}`)).toBeTruthy();
    // Written out in the sheet: no tag here opens a second sheet over it.
    expect(screen.getByText(DOWNRANK_PROVENANCE_DETAIL.gameFiles)).toBeTruthy();
    expect(screen.getAllByText(DOWNRANK_PROVENANCE_DETAIL.classicRules)).toHaveLength(2);
    // The switch isn't in this sheet, so its words say where it is.
    expect(screen.getByText(/nobody has checked in game which is right\. To see the numbers without it, switch the penalty off under More options\.$/)).toBeTruthy();
    expect(screen.queryByText(DOWNRANK_PROVENANCE_DETAIL.lowLevel)).toBeNull();
    expect(screen.queryByRole("button", { name: /what this means$/ })).toBeNull();
  });

  it("says who a spell that reaches several lands on, and links to what Forever changed in it", async () => {
    await open("?spell=priest-prayer-of-healing");
    expect(screen.getByText("Amounts are per party member it reaches.")).toBeTruthy();
    expect(screen.getByText("See what Forever changed in Prayer of Healing")).toBeTruthy();
  });
});
