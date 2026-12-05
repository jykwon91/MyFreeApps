import { WOW_CLASSES, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { DOWNRANK_PATH } from "@mygamingassistant/api-client/wow/data/downrank/downrankConfig";
import { SPELLBOOK_CLASSIC_DETAIL } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookProvenance";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { filterSpells } from "@mygamingassistant/api-client/wow/lib/spellbook/filterSpells";
import { loadSpellbookClass } from "@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass";
import { DEFAULT_SPELLBOOK_FILTERS } from "@mygamingassistant/api-client/wow/lib/spellbook/spellbookFilterParams";
import type { SpellbookClass } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookClass";
import type { SpellbookFilters } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilters";
import type { SpellbookRank } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookRank";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Keyboard } from "react-native";
import { PHONE_WOW_PAGES } from "../src/constants/wowMenu";
import { SPELL_COUNT_ANNOUNCE_DELAY_MS, SPELLBOOK_TEST_IDS } from "../src/constants/wowSpellbook";
import { scrollIntoView } from "../src/utils/scrollIntoView";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("../src/utils/scrollIntoView", () => ({ scrollIntoView: jest.fn() }));
// The real loader, which a test can make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass", () => ({
  loadSpellbookClass: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass").loadSpellbookClass),
}));

const LIST = "/wow-forever/spellbook";
const MAGE = `${LIST}/mage`;
const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadSpellbookClass);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const books = new Map<WowClassId, SpellbookClass>();
let mage: SpellbookClass;

/** "12 of 58 spells", from the data the app carries. */
function countFor(patch: Partial<SpellbookFilters>, data: SpellbookClass = mage): string {
  return `${filterSpells(data.spells, { ...DEFAULT_SPELLBOOK_FILTERS, ...patch }).spells.length} of ${data.spells.length} spells`;
}

/** The first spell, in any class, with a rank like this. */
function findSpell(wanted: (spell: SpellbookSpell, rank: SpellbookRank) => boolean) {
  for (const [classId, data] of books) {
    for (const spell of data.spells) {
      const rank = spell.ranks.find((each) => wanted(spell, each));
      if (rank) return { classId, data, spell, rank };
    }
  }
  throw new Error("no spell in the data is like that");
}

const url = (classId: WowClassId, spell: SpellbookSpell) => `${LIST}/${classId}?q=${encodeURIComponent(spell.name)}`;

function card(name: string) {
  const found = screen.getAllByTestId(SPELLBOOK_TEST_IDS.card).find((each) => within(each).queryByRole("header", { name }));
  if (!found) throw new Error(`no card for ${name}`);
  return found;
}

async function openCard(classId: WowClassId, spell: SpellbookSpell) {
  await renderApp(url(classId, spell));
  await screen.findByRole("header", { name: spell.name });
  if (spell.ranks.length > 1) {
    await fireEvent.press(within(card(spell.name)).getByRole("button", { name: `Show all ${spell.ranks.length} ranks, ${spell.name}` }));
  }
  return card(spell.name);
}

const openFilters = () => fireEvent.press(screen.getByRole("button", { name: /^Filters/ }));

beforeAll(async () => {
  for (const { id } of WOW_CLASSES) books.set(id, await loadSpellbookClass(id));
  mage = books.get("mage")!;
});
beforeEach(() => {
  announce.mockClear();
  jest.mocked(scrollIntoView).mockClear();
});

describe("the ways into a spellbook", () => {
  it("goes from the menu to the class list to a class's spells, and Back pops one at a time", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Spellbook, / }));
    await fireEvent.press(await screen.findByRole("button", { name: /^Mage, / }));
    expect(screen).toHavePathname(MAGE);
    expect(await screen.findByText(countFor({}))).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId(SPELLBOOK_TEST_IDS.classes)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("offers the classes in place of one the game doesn't have", async () => {
    await renderApp("/wow-forever");
    await screen.findByTestId("wow-menu");
    await act(async () => router.push(`${LIST}/bard`));
    expect(screen.getByText('There\'s no class called "bard".')).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Mage, / }));
    expect(screen).toHavePathname(MAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("loading a spellbook", () => {
  const BLOCKS = [SPELLBOOK_TEST_IDS.search, SPELLBOOK_TEST_IDS.filters, SPELLBOOK_TEST_IDS.count, SPELLBOOK_TEST_IDS.tabHeading, SPELLBOOK_TEST_IDS.card, SPELLBOOK_TEST_IDS.about];

  it("outlines the same blocks the loaded screen has", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(MAGE);
    expect(screen.getByRole("progressbar", { name: "Loading the spellbook" })).toBeTruthy();
    for (const block of BLOCKS) expect(screen.getAllByTestId(block, HIDDEN).length).toBeGreaterThan(0);
  });

  it("has those blocks once loaded", async () => {
    await renderApp(MAGE);
    await screen.findByText(countFor({}));
    expect(screen.queryByRole("progressbar")).toBeNull();
    for (const block of BLOCKS) expect(screen.getAllByTestId(block).length).toBeGreaterThan(0);
  });

  it("says when it can't load, and tries again in place", async () => {
    load.mockClear();
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(MAGE);
    expect(await screen.findByText("Couldn't load the spellbook.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(countFor({}))).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("narrowing a spellbook", () => {
  it("picks a tab in the sheet without adding to Back", async () => {
    await renderApp(LIST);
    await fireEvent.press(await screen.findByRole("button", { name: /^Mage, / }));
    const [first, second] = mage.tabs;
    await screen.findByText(countFor({}));
    await openFilters();
    await fireEvent.press(screen.getByRole("checkbox", { name: new RegExp(`^Spell tab: ${first.name} · \\d+$`) }));
    await fireEvent.press(screen.getByRole("checkbox", { name: new RegExp(`^Spell tab: ${second.name} · \\d+$`) }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ class: "mage", tab: String(second.id) });
    expect(screen.getByText(countFor({ tab: second.id }))).toBeTruthy();
    expect(screen.getAllByTestId(SPELLBOOK_TEST_IDS.tabHeading)).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: `Remove filter: ${second.name}` }));
    expect(screen.getByText(countFor({}))).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId(SPELLBOOK_TEST_IDS.classes)).toBeTruthy();
  });

  it("keeps only what differs from Classic, and Clear puts the sheet's filters back", async () => {
    await renderApp(MAGE);
    await screen.findByText(countFor({}));
    await openFilters();
    const different = filterSpells(mage.spells, DEFAULT_SPELLBOOK_FILTERS).differentCount;
    await fireEvent.press(screen.getByRole("switch", { name: `Only different from Classic (${different})` }));
    expect(screen.getByText(countFor({ differentOnly: true }))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText(countFor({}))).toBeTruthy();
  });

  it("doesn't keep the first digit of a level it refuses", async () => {
    await renderApp(MAGE);
    await screen.findByText(countFor({}));
    await openFilters();
    const level = screen.getByLabelText("Your level");
    await fireEvent(level, "focus");
    await fireEvent.changeText(level, "6");
    await fireEvent.changeText(level, "65");
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ class: "mage" });
    expect(screen.getByText(countFor({}))).toBeTruthy();
  });

  it("empties a refused level on Clear, though no level was ever set", async () => {
    await renderApp(`${MAGE}?diff=1`);
    await screen.findByText(countFor({ differentOnly: true }));
    await openFilters();
    await fireEvent.changeText(screen.getByLabelText("Your level"), "99");
    expect(screen.getByText("Enter a whole number from 1 to 60.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByDisplayValue("99")).toBeNull();
    expect(screen.queryByText("Enter a whole number from 1 to 60.")).toBeNull();
  });

  it("puts the search's keyboard away before the sheet covers it", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await renderApp(MAGE);
    await screen.findByText(countFor({}));
    await openFilters();
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it("ignores a tab the class doesn't have", async () => {
    await renderApp(`${MAGE}?tab=999999`);
    expect(await screen.findByText(countFor({}))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
  });

  it("drops talent spells at a level, and says so", async () => {
    const talent = mage.spells.find((spell) => spell.firstLevel === null && spell.talent !== null)!;
    await renderApp(MAGE);
    await screen.findByRole("header", { name: talent.name });
    expect(screen.queryByText(SPELLBOOK_COPY.levelNote(60))).toBeNull();
    await openFilters();
    await fireEvent.changeText(screen.getByLabelText("Your level"), "60");
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ class: "mage", lvl: "60" });
    expect(screen.getByText(countFor({ level: 60 }))).toBeTruthy();
    expect(screen.queryByRole("header", { name: talent.name })).toBeNull();
    expect(screen.getByText(SPELLBOOK_COPY.levelNote(60))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove filter: Your level: 60" })).toBeTruthy();
  });

  it("starts from a linked search, which typing then leaves out of the address", async () => {
    await renderApp(`${MAGE}?q=polymorph`);
    expect(await screen.findByText(countFor({ query: "polymorph" }))).toBeTruthy();
    expect(screen.getByDisplayValue("polymorph")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Search"), "frost");
    expect(screen.getByText(countFor({ query: "frost" }))).toBeTruthy();
    expect(screen).toHaveSearchParams({ class: "mage", q: "polymorph" });
  });

  it("reads out the new count only once the typing stops", async () => {
    await renderApp(MAGE);
    const search = await screen.findByLabelText("Search");
    await fireEvent.changeText(search, "p");
    await fireEvent.changeText(search, "polymorph");
    expect(announce).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTimeAsync(SPELL_COUNT_ANNOUNCE_DELAY_MS));
    expect(announce.mock.calls).toEqual([[countFor({ query: "polymorph" }), { queue: true }]]);
  });

  it("offers to reset the filters and the search when nothing matches", async () => {
    await renderApp(`${MAGE}?q=zzzz&diff=1&lvl=10`);
    expect(await screen.findByText("No spells match these filters.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByText(countFor({}))).toBeTruthy();
    expect(screen).toHaveSearchParams({ class: "mage" });
    expect(screen.queryByDisplayValue("zzzz")).toBeNull();
  });

  it("resets a search typed here too", async () => {
    await renderApp(MAGE);
    await fireEvent.changeText(await screen.findByLabelText("Search"), "zzzz");
    await fireEvent.press(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByText(countFor({}))).toBeTruthy();
    expect(screen.queryByDisplayValue("zzzz")).toBeNull();
  });
});

describe("a spell card", () => {
  it("keeps several ranks folded until asked, and brings the card back into view when they're hidden", async () => {
    const spell = mage.spells.find((each) => each.ranks.length > 3)!;
    await renderApp(url("mage", spell));
    await screen.findByRole("header", { name: spell.name });
    const show = `Show all ${spell.ranks.length} ranks, ${spell.name}`;
    expect(within(card(spell.name)).queryByTestId(SPELLBOOK_TEST_IDS.rank)).toBeNull();
    await fireEvent.press(within(card(spell.name)).getByRole("button", { name: show, expanded: false }));
    expect(within(card(spell.name)).getAllByTestId(SPELLBOOK_TEST_IDS.rank)).toHaveLength(spell.ranks.length);
    expect(scrollIntoView).not.toHaveBeenCalled();
    await fireEvent.press(within(card(spell.name)).getByRole("button", { name: `Hide ranks, ${spell.name}`, expanded: true }));
    expect(within(card(spell.name)).queryByTestId(SPELLBOOK_TEST_IDS.rank)).toBeNull();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("shows a spell's only rank without a toggle", async () => {
    const { classId, spell } = findSpell((each) => each.ranks.length === 1);
    const found = await openCard(classId, spell);
    expect(within(found).getAllByTestId(SPELLBOOK_TEST_IDS.rank)).toHaveLength(1);
    expect(within(found).queryByRole("button", { name: /ranks/ })).toBeNull();
  });

  it.each([
    ["a trainer's cost", (_s: SpellbookSpell, r: SpellbookRank) => r.learnedBy === "trainer" && r.cost !== null, SPELLBOOK_CLASSIC_DETAIL.cost],
    ["a quest", (_s: SpellbookSpell, r: SpellbookRank) => r.learnedBy === "quest", SPELLBOOK_CLASSIC_DETAIL.quest],
    ["a book", (_s: SpellbookSpell, r: SpellbookRank) => r.learnedBy === "book", SPELLBOOK_CLASSIC_DETAIL.book],
    ["a level only Classic gives", (_s: SpellbookSpell, r: SpellbookRank) => r.levelClassic && r.learnedBy !== "talent", SPELLBOOK_CLASSIC_DETAIL.level],
    ["a tooltip only Classic gives", (_s: SpellbookSpell, r: SpellbookRank) => r.textClassic, SPELLBOOK_CLASSIC_DETAIL.text],
  ])("tags %s as Classic data", async (_what, wanted, detail) => {
    const { classId, spell } = findSpell(wanted);
    const found = await openCard(classId, spell);
    const tags = within(found).getAllByRole("button", { name: "Classic data: what this means" });
    const seen: boolean[] = [];
    for (const tag of tags) {
      await fireEvent.press(tag);
      seen.push(screen.queryAllByText(detail).length > 0);
      if (seen.at(-1)) break;
      await fireEvent.press(screen.getAllByRole("button", { name: "Close" })[0]);
    }
    expect(seen).toContain(true);
  });

  it("says when a rank's tooltip can't be read", async () => {
    const { classId, spell } = findSpell((_s, rank) => rank.text === null);
    const found = await openCard(classId, spell);
    expect(within(found).getAllByText(SPELLBOOK_COPY.noTooltip).length).toBeGreaterThan(0);
  });

  it("tags what differs from Classic, talents and races", async () => {
    const changed = findSpell((spell) => spell.change === "changed");
    await renderApp(url(changed.classId, changed.spell));
    await screen.findByRole("header", { name: changed.spell.name });
    expect(within(card(changed.spell.name)).getByText("Different from Classic")).toBeTruthy();
  });

  it("names the races that alone learn a spell", async () => {
    const { classId, spell } = findSpell((each) => each.races.length === 1 && each.races[0] === 4);
    await renderApp(url(classId, spell));
    await screen.findByRole("header", { name: spell.name });
    expect(within(card(spell.name)).getByText("Night Elf only")).toBeTruthy();
  });
});

describe("a spell card's links", () => {
  const linked = () => findSpell((spell) => spell.downrank !== null && spell.change !== null);
  const talented = () => findSpell((spell) => spell.talent !== null);

  it("leaves out the pages the app doesn't have", async () => {
    const { classId, spell } = linked();
    await renderApp(url(classId, spell));
    await screen.findByRole("header", { name: spell.name });
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("leaves out the talent calculator", async () => {
    const { classId, spell } = talented();
    await renderApp(url(classId, spell));
    await screen.findByRole("header", { name: spell.name });
    expect(screen.queryByText(SPELLBOOK_COPY.talentLink)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("offers the downrank calculator once the app has it", async () => {
    const pages = PHONE_WOW_PAGES as Set<string>;
    pages.add(DOWNRANK_PATH);
    try {
      const { classId, spell } = linked();
      await renderApp(url(classId, spell));
      await screen.findByRole("header", { name: spell.name });
      expect(within(card(spell.name)).getByRole("link", { name: SPELLBOOK_COPY.downrankLink })).toBeTruthy();
      expect(screen.queryByText(/see what changed/)).toBeNull();
      expect(screen.queryByText(SPELLBOOK_COPY.talentLink)).toBeNull();
    } finally {
      pages.delete(DOWNRANK_PATH);
    }
  });

  it("explains where the spells come from", async () => {
    await renderApp(MAGE);
    await fireEvent.press(await screen.findByRole("button", { name: "Where this comes from" }));
    expect(screen.getByText(new RegExp(`build ${mage.clientBuild.replaceAll(".", "\\.")}.*\\(Game files\\)`))).toBeTruthy();
  });
});
