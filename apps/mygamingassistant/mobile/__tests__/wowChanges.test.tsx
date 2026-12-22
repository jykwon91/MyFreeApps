import { CHANGE_CATEGORIES, CHANGE_CATEGORY_LABEL, CHANGE_KIND_LABEL } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import { CHANGE_INDEX } from "@mygamingassistant/api-client/wow/data/changes/changeIndex";
import { CHANGES_COPY, changesNote } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CHANGE_LABEL, SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import wowIcons from "@mygamingassistant/api-client/wow/data/icons/wowIcons.json";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { changeCategoryOptions } from "@mygamingassistant/api-client/wow/lib/changes/changeCategoryOptions";
import { changeCountText } from "@mygamingassistant/api-client/wow/lib/changes/changeCountText";
import { filterChanges } from "@mygamingassistant/api-client/wow/lib/changes/filterChanges";
import { loadChangeRows } from "@mygamingassistant/api-client/wow/lib/changes/loadChangeRows";
import { filterSpells } from "@mygamingassistant/api-client/wow/lib/spellbook/filterSpells";
import { DEFAULT_SPELLBOOK_FILTERS } from "@mygamingassistant/api-client/wow/lib/spellbook/spellbookFilterParams";
import { loadSpellbookClass } from "@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass";
import type { ChangeCategory } from "@mygamingassistant/api-client/wow/types/changes/changeCategory";
import type { ChangeEntry } from "@mygamingassistant/api-client/wow/types/changes/changeEntry";
import type { ChangeFilters } from "@mygamingassistant/api-client/wow/types/changes/changeFilters";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import React from "react";
import { AccessibilityInfo, FlatList, Keyboard } from "react-native";
import { CHANGE_COUNT_ANNOUNCE_DELAY_MS, CHANGES_TEST_ID, CHANGES_TEST_IDS } from "../src/constants/wowChanges";
import { ITEM_SHEET_TEST_IDS } from "../src/constants/wowItems";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { wowIconUri } from "../src/utils/wowIconUri";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail or wait for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/changes/loadChangeRows", () => ({
  loadChangeRows: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/changes/loadChangeRows").loadChangeRows),
}));

const PAGE = "/wow-forever/changes";
const load = jest.mocked(loadChangeRows);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const dismiss = jest.spyOn(Keyboard, "dismiss");
const rows = {} as Record<ChangeCategory, readonly ChangeEntry[]>;

const BASE: ChangeFilters = { category: "talents", classId: null, query: "", sinceLastBuild: false };

/** "1,234 changes" for a set of filters, from the data the app carries. */
function countFor(patch: Partial<ChangeFilters>): string {
  const filters = { ...BASE, ...patch };
  return changeCountText(filterChanges(rows[filters.category], filters, CHANGE_INDEX.build).length);
}

const pattern = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);

beforeAll(async () => {
  const real = jest.requireActual<{ loadChangeRows: typeof loadChangeRows }>("@mygamingassistant/api-client/wow/lib/changes/loadChangeRows").loadChangeRows;
  for (const category of CHANGE_CATEGORIES) rows[category] = await real(category);
});
beforeEach(() => {
  announce.mockClear();
  dismiss.mockClear();
  load.mockClear();
});

describe("opening the changes", () => {
  it("is in the WoW menu, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Changes vs Classic, What Forever changed, old and new side by side\./ }));
    expect(await screen.findByTestId(CHANGES_TEST_ID)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("opens from a link with the menu underneath, on talents, and ends with the footer", async () => {
    await renderApp(PAGE);
    expect(await screen.findByText(countFor({}))).toBeTruthy();
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    expect(screen.getByRole("button", { name: CHANGES_COPY.noteTitle })).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("has no subtitle", async () => {
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    expect(screen.queryByText(CHANGES_COPY.subtitle)).toBeNull();
  });
});

describe("the categories", () => {
  it("are chips with their counts, one picked, in a radio group named Category", async () => {
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    expect(screen.getByLabelText(CHANGES_COPY.categoryLegend).props.accessibilityRole).toBe("radiogroup");
    for (const option of changeCategoryOptions(CHANGE_INDEX.counts)) {
      expect(screen.getByRole("radio", { name: `${CHANGES_COPY.categoryLegend}: ${option.label}`, checked: option.id === "talents" })).toBeTruthy();
    }
  });

  it("switch the rows after a loading outline, never add to Back, and keep the controls", async () => {
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    let release: () => void = () => undefined;
    load.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(rows.quests))));
    await fireEvent.press(screen.getByRole("radio", { name: new RegExp(`^${CHANGES_COPY.categoryLegend}: ${CHANGE_CATEGORY_LABEL.quests}`) }));
    expect(screen).toHaveSearchParams({ cat: "quests" });
    expect(await screen.findAllByTestId(CHANGES_TEST_IDS.card, { includeHiddenElements: true })).toHaveLength(6);
    expect(screen.getByTestId(CHANGES_TEST_IDS.categories)).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByText(countFor({ category: "quests" }))).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("never says nothing matches while the deferred filters still hold the last category", async () => {
    // A deferred value that never catches up: what a device shows for the frames before the background render.
    const held = jest.spyOn(React, "useDeferredValue").mockImplementation(((value: unknown) => React.useRef(value).current) as typeof React.useDeferredValue);
    try {
      await renderApp(PAGE);
      await screen.findByText(countFor({}));
      await fireEvent.press(screen.getByRole("radio", { name: new RegExp(`^${CHANGES_COPY.categoryLegend}: ${CHANGE_CATEGORY_LABEL.items}`) }));
      expect(await screen.findByText(/^[\d,]+ changes$/)).toBeTruthy();
      expect(screen.queryByText(CHANGES_COPY.empty)).toBeNull();
      expect(screen.queryByText("0 changes")).toBeNull();
    } finally {
      held.mockRestore();
    }
  });

  it("starts the next category from its top, not wherever the last one was scrolled to", async () => {
    const scroll = jest.spyOn(FlatList.prototype, "scrollToOffset");
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    expect(scroll).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("radio", { name: new RegExp(`^${CHANGES_COPY.categoryLegend}: ${CHANGE_CATEGORY_LABEL.quests}`) }));
    await screen.findByText(countFor({ category: "quests" }));
    expect(scroll).toHaveBeenCalledWith({ offset: 0, animated: false });
    scroll.mockRestore();
  });

  it.each(CHANGE_CATEGORIES)("%s: shows the first row of the category with its kind", async (category) => {
    await renderApp(`${PAGE}?cat=${category}`);
    expect(await screen.findByText(countFor({ category }))).toBeTruthy();
    const [first] = rows[category];
    expect(screen.getAllByText(CHANGE_KIND_LABEL[first.kind]).length).toBeGreaterThan(0);
  });
});

describe("while the rows load", () => {
  it("draws the same pieces as the loaded screen: the controls, a count and six cards", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    const ids = Object.values(CHANGES_TEST_IDS);
    const skeleton = await screen.findByTestId(CHANGES_TEST_ID);
    // The category chips sit above the list, so they are looked for on the screen.
    const counts = () => ids.map((id) => screen.queryAllByTestId(id, { includeHiddenElements: true }).length);
    const loading = counts();
    expect(loading.slice(0, 3)).toEqual([1, 1, 1]);
    expect(loading[3]).toBe(1);
    expect(within(skeleton).getAllByTestId(CHANGES_TEST_IDS.card, { includeHiddenElements: true })).toHaveLength(6);
  });

  it("says it couldn't load, and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(`${PAGE}?cat=items`);
    expect(await screen.findByText("Couldn't load the items changes.")).toBeTruthy();
    expect(screen.getByTestId(CHANGES_TEST_IDS.categories)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(countFor({ category: "items" }))).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen).toHaveSearchParams({ cat: "items" });
  });
});

describe("searching", () => {
  const word = () => rows.talents[0].name.split(" ")[0];

  it("starts from a link's search, keeps typing off the route, and counts what matches", async () => {
    await renderApp(`${PAGE}?q=${encodeURIComponent(word())}`);
    expect(await screen.findByDisplayValue(word())).toBeTruthy();
    expect(screen.getByText(countFor({ query: word() }))).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(CHANGES_COPY.searchLabel), "zzzzqqqq");
    expect(await screen.findByText(CHANGES_COPY.empty)).toBeTruthy();
    expect(screen).toHaveSearchParams({ q: word() });
  });

  it("reads nothing out when the screen opens", async () => {
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    await act(async () => jest.advanceTimersByTimeAsync(CHANGE_COUNT_ANNOUNCE_DELAY_MS * 2));
    expect(announce).not.toHaveBeenCalled();
  });

  it("reads the new count at the first tap, never the one on screen before it", async () => {
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    await act(async () => jest.advanceTimersByTimeAsync(CHANGE_COUNT_ANNOUNCE_DELAY_MS * 2));
    await fireEvent.press(screen.getByRole("radio", { name: new RegExp(`^${CHANGES_COPY.categoryLegend}: ${CHANGE_CATEGORY_LABEL.quests}`) }));
    await screen.findByText(countFor({ category: "quests" }));
    await act(async () => jest.advanceTimersByTimeAsync(CHANGE_COUNT_ANNOUNCE_DELAY_MS * 2));
    expect(announce).not.toHaveBeenCalledWith(countFor({}), expect.anything());
    expect(announce).toHaveBeenLastCalledWith(countFor({ category: "quests" }), { queue: true });
  });

  it("reads the count out once the typing stops", async () => {
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    await fireEvent.changeText(screen.getByLabelText(CHANGES_COPY.searchLabel), word());
    expect(announce).not.toHaveBeenCalledWith(countFor({ query: word() }), expect.anything());
    await act(async () => jest.advanceTimersByTimeAsync(CHANGE_COUNT_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(countFor({ query: word() }), { queue: true });
  });

  it("offers to clear only what is set when nothing matches", async () => {
    await renderApp(`${PAGE}?q=zzzzqqqq`);
    expect(await screen.findByText(CHANGES_COPY.empty)).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search"));
    expect(await screen.findByText(countFor({}))).toBeTruthy();
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ q: expect.anything() }));
  });

  it("offers to clear the search and the filters when both are set, and the filters alone", async () => {
    await renderApp(`${PAGE}?q=zzzzqqqq&class=mage`);
    await fireEvent.press(await screen.findByText("Clear search and filters"));
    expect(await screen.findByText(countFor({}))).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });

  it("offers to clear the filters when only they leave nothing", async () => {
    const empty = CHANGE_CATEGORIES.flatMap((category) =>
      (["warrior", "mage", "rogue", "priest", "druid", "hunter", "paladin", "shaman", "warlock"] as const).map((classId) => ({ category, classId })),
    ).find(({ category, classId }) => ["talents", "spells", "items"].includes(category) && filterChanges(rows[category], { ...BASE, category, classId, sinceLastBuild: true }, CHANGE_INDEX.build).length === 0);
    expect(empty).toBeDefined();
    await renderApp(`${PAGE}?cat=${empty!.category}&class=${empty!.classId}&since=1`);
    await fireEvent.press(await screen.findByText("Clear filters"));
    expect(await screen.findByText(countFor({ category: empty!.category }))).toBeTruthy();
  });
});

describe("the filters", () => {
  it("show the class row only where rows carry classes, and apply as picked without adding to Back", async () => {
    await renderApp(`${PAGE}?cat=spells`);
    await screen.findByText(countFor({ category: "spells" }));
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    expect(dismiss).toHaveBeenCalled();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Class: Mage" }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ cat: "spells", class: "mage" });
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    expect(await screen.findByText(countFor({ category: "spells", classId: "mage" }))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Mage" }));
    expect(screen).toHaveSearchParams({ cat: "spells" });
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("leave out the class row in quests and zones, and count no class left over from another category", async () => {
    await renderApp(`${PAGE}?cat=quests&class=mage`);
    await screen.findByText(countFor({ category: "quests" }));
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Remove filter/ })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await screen.findByRole("button", { name: "Done" });
    expect(screen.queryByRole("checkbox", { name: /^Class: / })).toBeNull();
  });

  it("show a class's chip and count in the class categories", async () => {
    await renderApp(`${PAGE}?cat=items&class=rogue`);
    expect(await screen.findByRole("button", { name: "Filters (1)" })).toBeTruthy();
    expect(screen.getByText(countFor({ category: "items", classId: "rogue" }))).toBeTruthy();
  });

  it("switch to what changed since the last build, with its chip, and back off", async () => {
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("switch", { name: CHANGES_COPY.sinceLabel(CHANGE_INDEX.previousBuild!) }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ since: "1" });
    expect(await screen.findByText(countFor({ sinceLastBuild: true }))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Since last build" }));
    expect(screen).toHaveSearchParams({});
  });

  it("clear from the sheet, leaving the search alone", async () => {
    await renderApp(`${PAGE}?q=${encodeURIComponent(rows.talents[0].name.split(" ")[0])}&class=mage&since=1`);
    await fireEvent.press(await screen.findByRole("button", { name: "Filters (2)" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Clear" }));
    expect(screen).toHaveSearchParams({ q: rows.talents[0].name.split(" ")[0] });
  });
});

describe("a change's card", () => {
  const withBothSides = () => rows.talents.find((entry) => entry.rows.some(([, classic, forever]) => classic !== null && forever !== null))!;

  it("shows the name, the kind, the classes and the summary", async () => {
    const entry = withBothSides();
    await renderApp(`${PAGE}?q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ query: entry.name }));
    expect(screen.getAllByText(entry.name).length).toBeGreaterThan(0);
    expect(screen.getAllByText(CHANGE_KIND_LABEL[entry.kind]).length).toBeGreaterThan(0);
    expect(screen.getAllByText(entry.summary).length).toBeGreaterThan(0);
  });

  it("stacks each row as its label, then Classic, then Forever", async () => {
    const entry = withBothSides();
    const [label, classic, forever] = entry.rows.find(([, c, f]) => c !== null && f !== null)!;
    await renderApp(`${PAGE}?q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ query: entry.name }));
    expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    expect(screen.getAllByText(`${CHANGES_COPY.rowClassic}: ${classic}`).length).toBeGreaterThan(0);
    expect(screen.getAllByText(`${CHANGES_COPY.rowForever}: ${forever}`).length).toBeGreaterThan(0);
  });

  it("shows a side the game doesn't have as a dash, read as 'not there'", async () => {
    const entry = rows.items.find((each) => each.rows.some(([, classic]) => classic === null))!;
    await renderApp(`${PAGE}?cat=items&q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ category: "items", query: entry.name }));
    const notThere = screen.getAllByLabelText(`${CHANGES_COPY.rowClassic}: ${CHANGES_COPY.notThereSpoken}`);
    expect(notThere.length).toBeGreaterThan(0);
    expect(notThere[0]).toHaveTextContent(`${CHANGES_COPY.rowClassic}: ${CHANGES_COPY.notThere}`);
  });

  it("draws an item's icon from the icon file once it has loaded, and an empty frame until then", async () => {
    const entry = rows.items.find((each) => each.iconItemId !== null && itemIcon(each.iconItemId, wowIcons as unknown as WowIconFile) !== null)!;
    const { fileDataId } = itemIcon(entry.iconItemId!, wowIcons as unknown as WowIconFile)!;
    await renderApp(`${PAGE}?cat=items&q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ category: "items", query: entry.name }));
    await waitFor(() =>
      expect(screen.queryAllByTestId("game-icon", { includeHiddenElements: true }).some((icon) => [icon.props.source].flat()[0].uri === wowIconUri(fileDataId))).toBe(true),
    );
  });

  it("opens an item's details sheet from its name, and never leaves the screen", async () => {
    const entry = rows.items.find((each) => each.itemId !== null)!;
    await renderApp(`${PAGE}?cat=items&q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ category: "items", query: entry.name }));
    const link = screen.getAllByTestId(ITEM_SHEET_TEST_IDS.link)[0];
    await fireEvent.press(link);
    expect(dismiss).toHaveBeenCalled();
    expect(await screen.findByText("Close")).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
  });

  it("makes a talent's name a link that opens the calculator on that talent, and Back returns to the list", async () => {
    const entry = rows.talents.find((each) => each.href !== null)!;
    await renderApp(`${PAGE}?q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ query: entry.name }));
    await fireEvent.press(screen.getAllByRole("link", { name: pattern(entry.name) })[0]);
    expect(screen).toHavePathname(entry.href!.split("?")[0]);
    expect(await screen.findByRole("adjustable", { name: /, picked$/ })).toBeTruthy();
    expect(within(screen.getByTestId("talent-bar")).getByText(entry.name.replace(/ \(.*\)$/, ""))).toBeTruthy();
    await act(async () => router.back());
    expect(screen).toHavePathname(PAGE);
  });

  it("opens a zone on the World Map from its name", async () => {
    const entry = rows.zones.find((zone) => zone.href);
    if (!entry?.href) throw new Error("no zone with a map link");
    await renderApp(`${PAGE}?cat=zones&q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ category: "zones", query: entry.name }));
    await fireEvent.press(screen.getAllByRole("link", { name: pattern(entry.name) })[0]);
    expect(screen).toHavePathname("/wow-forever/map");
    // The link's own params; the map adds its view to them.
    expect(screen).toHaveSearchParams(expect.objectContaining(Object.fromEntries(new URLSearchParams(entry.href.split("?")[1]))));
    await act(async () => router.back());
    expect(screen).toHavePathname(PAGE);
  });

  it("makes a quest's name a link that opens the quest's page, and Back returns to the list", async () => {
    const entry = rows.quests[0];
    await renderApp(`${PAGE}?cat=quests&q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ category: "quests", query: entry.name }));
    await fireEvent.press(screen.getAllByRole("link", { name: pattern(entry.name) })[0]);
    expect(screen).toHavePathname(entry.href as string);
    await act(async () => router.back());
    expect(screen).toHavePathname(PAGE);
  });

  it("names a row's classes", async () => {
    const entry = rows.spells.find((each) => each.classes.length > 0)!;
    await renderApp(`${PAGE}?cat=spells&q=${encodeURIComponent(entry.name)}`);
    await screen.findByText(countFor({ category: "spells", query: entry.name }));
    expect(screen.getAllByText(findClass(entry.classes[0])!.name).length).toBeGreaterThan(0);
  });
});

describe("the About row", () => {
  it("says how the list is made, from the index", async () => {
    await renderApp(PAGE);
    await fireEvent.press(await screen.findByRole("button", { name: CHANGES_COPY.noteTitle }));
    const { intro } = changesNote(CHANGE_INDEX);
    expect(await screen.findByText(intro)).toBeTruthy();
  });
});

describe("the links that lead here", () => {
  it("a spell card's link opens Class spells for that class, searched for the spell", async () => {
    const mage = await loadSpellbookClass("mage");
    // A spell whose name finds only itself, so there is one card and one link.
    const spell = mage.spells.find((each) => each.change !== null && filterSpells(mage.spells, { ...DEFAULT_SPELLBOOK_FILTERS, query: each.name }).spells.length === 1)!;
    await renderApp(`/wow-forever/spellbook/mage?q=${encodeURIComponent(spell.name)}`);
    await fireEvent.press(await screen.findByRole("link", { name: SPELLBOOK_COPY.changeLink(CHANGE_LABEL[spell.change!]) }));
    expect(screen).toHavePathname(PAGE);
    expect(screen).toHaveSearchParams({ cat: "spells", class: "mage", q: spell.name });
    expect(await screen.findByDisplayValue(spell.name)).toBeTruthy();
    expect(screen.getByText(countFor({ category: "spells", classId: "mage", query: spell.name }))).toBeTruthy();
    await act(async () => router.back());
    expect(screen).toHavePathname("/wow-forever/spellbook/mage");
  });

  it("a class page's 'See all in Changes' opens its talents, and its spells", async () => {
    await renderApp("/wow-forever/classes/mage");
    const links = await screen.findAllByText("See all in Changes →");
    await fireEvent.press(links[0]);
    expect(screen).toHavePathname(PAGE);
    expect(screen).toHaveSearchParams({ class: "mage" });
    expect(await screen.findByText(countFor({ classId: "mage" }))).toBeTruthy();
    await act(async () => router.back());
    await fireEvent.press((await screen.findAllByText("See all in Changes →"))[1]);
    expect(screen).toHaveSearchParams({ cat: "spells", class: "mage" });
    expect(await screen.findByText(countFor({ category: "spells", classId: "mage" }))).toBeTruthy();
  });

  it("the About row puts a field's keyboard away first", async () => {
    await renderApp(PAGE);
    await screen.findByText(countFor({}));
    dismiss.mockClear();
    await fireEvent.press(screen.getByRole("button", { name: CHANGES_COPY.noteTitle }));
    expect(dismiss).toHaveBeenCalled();
  });

  it("a class page's Spell changes and Talent changes tools open that class's rows", async () => {
    await renderApp("/wow-forever/classes/mage");
    await fireEvent.press(await screen.findByRole("button", { name: /^Spell changes vs Classic/ }));
    expect(screen).toHavePathname(PAGE);
    expect(screen).toHaveSearchParams(expect.objectContaining({ cat: "spells", class: "mage" }));
    await act(async () => router.back());
    await fireEvent.press(await screen.findByRole("button", { name: /^Talent changes vs Classic/ }));
    expect(screen).toHaveSearchParams(expect.objectContaining({ class: "mage" }));
    expect(await screen.findByText(countFor({ classId: "mage" }))).toBeTruthy();
  });

  it("the downrank heading's link opens that spell's changes", async () => {
    await renderApp("/wow-forever/downrank?spell=priest-heal");
    const link = await screen.findByRole("link", { name: /^See what Forever changed in / });
    const name = String(link.props.accessibilityLabel ?? within(link).getByText(/./).props.children).replace("See what Forever changed in ", "");
    await fireEvent.press(link);
    expect(screen).toHavePathname(PAGE);
    expect(screen).toHaveSearchParams(expect.objectContaining({ cat: "spells", class: "priest", q: name }));
    expect(await screen.findByDisplayValue(name)).toBeTruthy();
    expect(screen.getByText(countFor({ category: "spells", classId: "priest", query: name }))).toBeTruthy();
  });
});
