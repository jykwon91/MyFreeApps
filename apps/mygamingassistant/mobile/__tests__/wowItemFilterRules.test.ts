import { activeFilterCount, DEFAULT_ITEM_FILTERS } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserParams";
import type { ItemBrowserFilters } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemBrowserFilters";
import { ITEM_SORT_CHOICES } from "../src/constants/wowItems";
import { clearSearchLabel } from "../src/utils/clearSearchLabel";
import { itemBrowserFilterChips, withoutItemFilter } from "../src/utils/itemBrowserFilterChips";
import { itemFacetOptions, toggledFacet } from "../src/utils/itemFacetOptions";
import { itemSortChoiceFor, itemSortChoiceValue } from "../src/utils/itemSortChoice";

const EVERYTHING: ItemBrowserFilters = {
  query: "helm",
  qualities: ["rare", "epic"],
  groups: ["armor"],
  slots: ["head", "chest"],
  types: ["Plate"],
  changes: ["new", "changed"],
  requiredMin: 20,
  requiredMax: 40,
  itemLevelMin: 30,
  itemLevelMax: 60,
};

const CASES: [string, ItemBrowserFilters][] = [
  ["no filters", DEFAULT_ITEM_FILTERS],
  ["a search alone", { ...DEFAULT_ITEM_FILTERS, query: "helm" }],
  ["one chip", { ...DEFAULT_ITEM_FILTERS, qualities: ["epic"] }],
  ["one bound", { ...DEFAULT_ITEM_FILTERS, itemLevelMax: 40 }],
  ["every kind at once", EVERYTHING],
];

describe("the item filters in use", () => {
  it.each(CASES)("%s: the chips are as many as the Filters button counts", (_name, filters) => {
    expect(itemBrowserFilterChips(filters)).toHaveLength(activeFilterCount(filters));
  });

  it.each(CASES)("%s: removing every chip leaves no filter on", (_name, filters) => {
    let left = filters;
    for (const chip of itemBrowserFilterChips(filters)) left = { ...left, ...withoutItemFilter(left, chip) };
    expect(activeFilterCount(left)).toBe(0);
    expect(left.query).toBe(filters.query);
  });

  it("removes only the chip it is, leaving its neighbours", () => {
    const chip = itemBrowserFilterChips(EVERYTHING).find((each) => each.label === "Rare")!;
    expect(withoutItemFilter(EVERYTHING, chip)).toEqual({ qualities: ["epic"] });
  });

  it("words a bound with its level and the way it limits", () => {
    expect(itemBrowserFilterChips({ ...DEFAULT_ITEM_FILTERS, requiredMin: 20, itemLevelMax: 60 }).map((chip) => chip.label)).toEqual([
      "Required level from 20",
      "Item level to 60",
    ]);
  });
});

describe("a group of filter chips", () => {
  const counts = new Map([["rare", 5], ["epic", 0], ["poor", 0]]);

  it("dims a chip with nothing to show unless it is picked, and counts each", () => {
    expect(itemFacetOptions(["rare", "epic", "poor"] as const, (each) => each, counts, ["poor"])).toEqual([
      { value: "rare", label: "rare 5", disabled: false },
      { value: "epic", label: "epic 0", disabled: true },
      { value: "poor", label: "poor 0", disabled: false },
    ]);
  });

  it("switches a value on or off, in the options' order, and ignores a value that is no option", () => {
    const options = ["a", "b", "c"] as const;
    expect(toggledFacet(options, ["c"], "a")).toEqual(["a", "c"]);
    expect(toggledFacet(options, ["a", "c"], "a")).toEqual(["c"]);
    expect(toggledFacet(options, ["a"], "zzz")).toEqual(["a"]);
  });
});

describe("what the empty list offers to clear", () => {
  it.each([
    [true, true, "Clear search and filters"],
    [true, false, "Clear search"],
    [false, true, "Clear filters"],
    [false, false, null],
  ])("search %s, filters %s: %s", (hasQuery, hasFilters, expected) => {
    expect(clearSearchLabel(hasQuery, hasFilters)).toBe(expected);
  });
});

describe("the sort choices", () => {
  it("are the three sorts each in both directions, each with a different value and words", () => {
    expect(ITEM_SORT_CHOICES).toHaveLength(6);
    expect(new Set(ITEM_SORT_CHOICES.map(itemSortChoiceValue)).size).toBe(6);
    expect(new Set(ITEM_SORT_CHOICES.map((choice) => choice.label)).size).toBe(6);
  });

  it("find the one in use", () => {
    for (const choice of ITEM_SORT_CHOICES) expect(itemSortChoiceFor(choice.sort, choice.direction)).toBe(choice);
  });
});
