import { ITEM_BROWSER_COPY } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import { filterItems } from "@mygamingassistant/api-client/wow/lib/itemBrowser/filterItems";
import { itemBrowserCountText } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserCountText";
import { loadItemIndex } from "@mygamingassistant/api-client/wow/lib/itemBrowser/loadItemIndex";
import { sortItems } from "@mygamingassistant/api-client/wow/lib/itemBrowser/sortItems";
import { DEFAULT_ITEM_FILTERS } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserParams";
import type { ItemIndex } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemIndex";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Dimensions } from "react-native";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS, ITEM_LEVEL_FIELDS_TEST_ID, ITEM_SKELETON_ABOUT_TEST_ID, ITEMS_TEST_ID, ITEMS_TEST_IDS } from "../src/constants/wowItems";
import { NUMBER_FIELD_MESSAGES } from "../src/constants/numberField";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { renderApp } from "../test-support/renderApp";
import { MIN_TOUCH_TARGET } from "@platform/mobile";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail or wait for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/itemBrowser/loadItemIndex", () => ({
  loadItemIndex: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/itemBrowser/loadItemIndex").loadItemIndex),
}));

const PAGE = "/wow-forever/items";
const load = jest.mocked(loadItemIndex);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let index: ItemIndex;

/** "1,234 items" for a filter, from the data the app carries. */
function countFor(filters: Partial<typeof DEFAULT_ITEM_FILTERS>): string {
  return itemBrowserCountText(filterItems(index.items, { ...DEFAULT_ITEM_FILTERS, ...filters }).items.length);
}

const everyItem = () => countFor({});

beforeAll(async () => {
  index = await jest.requireActual<{ loadItemIndex: () => Promise<ItemIndex> }>("@mygamingassistant/api-client/wow/lib/itemBrowser/loadItemIndex").loadItemIndex();
});
beforeEach(() => {
  announce.mockClear();
  load.mockClear();
});

describe("opening the item list", () => {
  it("is in the WoW menu, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Items, Search gear by name, slot, type and level\./ }));
    expect(await screen.findByTestId(ITEMS_TEST_ID)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("opens from a link with the menu underneath, and ends with the footer", async () => {
    await renderApp(PAGE);
    expect(await screen.findByText(everyItem())).toBeTruthy();
    expect(screen.getByRole("button", { name: ITEM_BROWSER_COPY.noteTitle })).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("has the footer after the list", async () => {
    await renderApp(PAGE);
    await screen.findByText(everyItem());
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
  });

  it("opens an item's page on a tap, and Back returns to the list", async () => {
    await renderApp(PAGE);
    const [first] = sortItems(index.items, "ilvl", "desc");
    await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^${first.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, `) }));
    expect(screen).toHavePathname(`${PAGE}/${first.id}`);
    await act(async () => router.back());
    expect(screen).toHavePathname(PAGE);
    expect(screen.getByTestId(ITEMS_TEST_ID)).toBeTruthy();
  });
});

describe("while the list loads", () => {
  it("draws the same pieces as the loaded screen: search, filter bar, count and eight rows", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    const ids = (root: ReturnType<typeof screen.getByTestId>) => Object.values(ITEMS_TEST_IDS).map((id) => within(root).queryAllByTestId(id, { includeHiddenElements: true }).length);
    const skeleton = await screen.findByTestId(`${ITEMS_TEST_ID}-pending`);
    expect(ids(skeleton)).toEqual([1, 1, 1, 8]);
  });

  it("has those pieces once loaded", async () => {
    await renderApp(PAGE);
    await screen.findByText(everyItem());
    for (const id of [ITEMS_TEST_IDS.search, ITEMS_TEST_IDS.filterBar, ITEMS_TEST_IDS.count]) expect(screen.getAllByTestId(id)).toHaveLength(1);
    expect(screen.getAllByTestId(ITEMS_TEST_IDS.row).length).toBeGreaterThan(0);
  });

  it("says it couldn't load, and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(PAGE);
    expect(await screen.findByText("Couldn't load the item list.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(everyItem())).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("searching", () => {
  it("starts from a link's search, keeps typing off the route, and counts what matches", async () => {
    await renderApp(`${PAGE}?q=lionheart`);
    expect(await screen.findByDisplayValue("lionheart")).toBeTruthy();
    expect(screen.getByText(countFor({ query: "lionheart" }))).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Search items by name"), "lionheart helm");
    expect(await screen.findByText(countFor({ query: "lionheart helm" }))).toBeTruthy();
    expect(screen).toHaveSearchParams({ q: "lionheart" });
  });

  it("says when a misspelling shows close spellings", async () => {
    await renderApp(PAGE);
    await fireEvent.changeText(await screen.findByLabelText("Search items by name"), "lionhart helm");
    expect(await screen.findByText(new RegExp(`${ITEM_BROWSER_COPY.fuzzyNote}$`))).toBeTruthy();
  });

  it("reads the count out once the typing stops", async () => {
    await renderApp(PAGE);
    await screen.findByText(everyItem());
    await fireEvent.changeText(screen.getByLabelText("Search items by name"), "lionheart");
    expect(announce).not.toHaveBeenCalledWith(countFor({ query: "lionheart" }), expect.anything());
    await act(async () => jest.advanceTimersByTimeAsync(ITEM_COUNT_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(countFor({ query: "lionheart" }), { queue: true });
  });

  it("offers to clear only what is set when nothing matches", async () => {
    await renderApp(`${PAGE}?q=zzzzqqqq`);
    expect(await screen.findByText("No items match these filters.")).toBeTruthy();
    expect(screen.getByText("Clear search", { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search"));
    expect(await screen.findByText(everyItem())).toBeTruthy();
  });

  it("offers to clear the search and the filters when both are set", async () => {
    await renderApp(`${PAGE}?q=zzzzqqqq&quality=rare`);
    await fireEvent.press(await screen.findByText("Clear search and filters"));
    expect(await screen.findByText(everyItem())).toBeTruthy();
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ q: expect.anything() }));
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ quality: expect.anything() }));
  });

  it("offers to clear the filters when only they leave nothing", async () => {
    await renderApp(`${PAGE}?quality=rare&type=Cloth&slot=back&imin=300`);
    await fireEvent.press(await screen.findByText("Clear filters"));
    expect(await screen.findByText(everyItem())).toBeTruthy();
  });
});

describe("the filters", () => {
  it("apply as they are picked, show as chips and in the button, and never add to Back", async () => {
    await renderApp(PAGE);
    await fireEvent.press(await screen.findByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: /^Quality: Epic / }));
    await fireEvent.press(screen.getByRole("checkbox", { name: /^Item class: Armor / }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ quality: "epic", class: "armor" });
    expect(screen.getByRole("button", { name: "Filters (2)" })).toBeTruthy();
    expect(await screen.findByText(countFor({ qualities: ["epic"], groups: ["armor"] }))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Epic" }));
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Armor" }));
    expect(screen).toHaveSearchParams({});
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("dim and disable a chip that would show nothing, unless it is picked", async () => {
    await renderApp(`${PAGE}?type=Shield`);
    await fireEvent.press(await screen.findByRole("button", { name: "Filters (1)" }));
    const empty = await screen.findByRole("checkbox", { name: /^Slot: Head 0$/ });
    expect(empty).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /^Armor or weapon type: Shield \d/, checked: true })).toBeEnabled();
  });

  it("shows how many items each chip would show", async () => {
    await renderApp(PAGE);
    await fireEvent.press(await screen.findByRole("button", { name: "Filters" }));
    const epic = filterItems(index.items, { ...DEFAULT_ITEM_FILTERS }).counts.quality.get("epic")!;
    expect(await screen.findByRole("checkbox", { name: `Quality: Epic ${epic.toLocaleString()}` })).toBeTruthy();
  });

  it("clear from the sheet, and the sheet's Clear button leaves the search alone", async () => {
    await renderApp(`${PAGE}?q=helm&quality=epic`);
    await fireEvent.press(await screen.findByRole("button", { name: "Filters (1)" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Clear" }));
    expect(screen).toHaveSearchParams({ q: "helm" });
    expect(screen.getByDisplayValue("helm")).toBeTruthy();
  });
});

describe("the level ranges", () => {
  async function openRanges(url = PAGE) {
    await renderApp(url);
    await fireEvent.press(await screen.findByRole("button", { name: /^Filters/ }));
    return screen.findByLabelText("Required level from");
  }

  it("apply when the field is left, never at a first digit on the way to a number", async () => {
    const from = await openRanges();
    await fireEvent(from, "focus");
    await fireEvent.changeText(from, "5");
    expect(screen).toHaveSearchParams({});
    await fireEvent.changeText(from, "52");
    await fireEvent(from, "blur");
    expect(screen).toHaveSearchParams({ rmin: "52" });
    expect(screen.getByRole("button", { name: /^Filters \(1\)/ })).toBeTruthy();
  });

  it("refuse a number outside the range, say so, and never apply it", async () => {
    const from = await openRanges();
    await fireEvent(from, "focus");
    await fireEvent.changeText(from, String(MAX_LEVEL + 40));
    expect(screen.getByText(NUMBER_FIELD_MESSAGES.outOfRange(1, MAX_LEVEL))).toBeTruthy();
    await fireEvent(from, "blur");
    expect(screen).toHaveSearchParams({});
  });

  it("read a backwards range low to high, as the list does", async () => {
    await renderApp(`${PAGE}?rmin=50&rmax=20`);
    expect(await screen.findByText(countFor({ requiredMin: 50, requiredMax: 20 }))).toBeTruthy();
    expect(countFor({ requiredMin: 50, requiredMax: 20 })).toBe(countFor({ requiredMin: 20, requiredMax: 50 }));
    expect(countFor({ requiredMin: 50, requiredMax: 20 })).not.toBe("0 items");
  });
});

describe("Clear in the filters sheet while a range field has text typed", () => {
  it("leaves no range behind: the typed number and the other bound are both dropped", async () => {
    await renderApp(`${PAGE}?quality=epic&rmax=40`);
    await fireEvent.press(await screen.findByRole("button", { name: "Filters (2)" }));
    const from = await screen.findByLabelText("Required level from");
    await fireEvent(from, "focus");
    await fireEvent.changeText(from, "30");
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByLabelText("Required level from").props.value).toBe("");
    expect(screen.getByLabelText("Required level to").props.value).toBe("");
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ rmin: expect.anything() }));
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ rmax: expect.anything() }));
    expect(screen.getByText(everyItem())).toBeTruthy();
  });
});

describe("the sort", () => {
  it("offers six orders, applies a pick, closes, and never adds to Back", async () => {
    await renderApp(PAGE);
    await fireEvent.press(await screen.findByRole("button", { name: "Sort: Item level, highest first" }));
    for (const label of ["Item level, lowest first", "Required level, highest first", "Required level, lowest first", "Name, A to Z", "Name, Z to A"]) {
      expect(await screen.findByText(label)).toBeTruthy();
    }
    await fireEvent.press(screen.getByText("Name, A to Z"));
    expect(screen).toHaveSearchParams({ sort: "name" });
    expect(await screen.findByRole("button", { name: "Sort: Name, A to Z" })).toBeTruthy();
    const [first] = sortItems(index.items, "name", "asc");
    expect(await screen.findByRole("button", { name: new RegExp(`^${first.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, `) })).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts from a link's order", async () => {
    await renderApp(`${PAGE}?sort=req&dir=asc`);
    expect(await screen.findByRole("button", { name: "Sort: Required level, lowest first" })).toBeTruthy();
  });
});

describe("the list's rows", () => {
  it("read as one: name, quality, slot, levels and Forever's mark", async () => {
    await renderApp(`${PAGE}?change=new&sort=name`);
    const row = (await screen.findAllByTestId(ITEMS_TEST_IDS.row))[0];
    const button = within(row).getByRole("button");
    expect(button.props.accessibilityLabel).toMatch(/^.+, (Uncommon|Rare|Epic|Legendary|Poor|Common|Artifact|Heirloom), [^·]+, Item level \d+(, Requires level \d+)?, New in Forever$/);
    expect(within(row).getByText("New in Forever")).toBeTruthy();
  });
});

describe("the About row", () => {
  it("says where the list comes from and what the two marks mean, without pointing at controls elsewhere", async () => {
    await renderApp(PAGE);
    await fireEvent.press(await screen.findByRole("button", { name: ITEM_BROWSER_COPY.noteTitle }));
    expect(await screen.findByText(/uncommon and better items with stats that the Forever game files have shown/)).toBeTruthy();
    expect(screen.getByText(/means the item isn't in the Classic Era game files/)).toBeTruthy();
    expect(screen.queryByText(/Open an item to see/)).toBeNull();
  });
});

describe("what the website has that the phone leaves out", () => {
  it("has no subtitle, addon card, List/Grid switch or Show more", async () => {
    await renderApp(PAGE);
    await screen.findByText(everyItem());
    expect(screen.queryByText(/Search and filter the gear/)).toBeNull();
    expect(screen.queryByText(/addon/i)).toBeNull();
    expect(screen.queryByText("Grid")).toBeNull();
    expect(screen.queryByText(/^Show \d+ more/)).toBeNull();
  });
});

describe("the search field's clear button", () => {
  it("clears the typed words and the link's search together", async () => {
    await renderApp(`${PAGE}?q=lionheart`);
    await screen.findByDisplayValue("lionheart");
    await fireEvent.press(screen.getByLabelText("Clear search"));
    expect(screen.queryByDisplayValue("lionheart")).toBeNull();
    expect(await screen.findByText(everyItem())).toBeTruthy();
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ q: expect.anything() }));
  });
});

describe("large text", () => {
  /** The direction of the row of boxes the "from" field sits in, at a text scale. */
  async function directionAt(fontScale: number): Promise<unknown> {
    const before = Dimensions.get("window");
    Dimensions.set({ window: { ...before, fontScale } });
    try {
      await renderApp(PAGE);
      await fireEvent.press(await screen.findByRole("button", { name: /^Filters/ }));
      await screen.findByLabelText("Required level from");
      return [screen.getAllByTestId(ITEM_LEVEL_FIELDS_TEST_ID)[0].props.style].flat(Infinity).find((style) => style?.flexDirection)?.flexDirection;
    } finally {
      Dimensions.set({ window: before });
    }
  }

  it("puts the two level boxes side by side at normal size", async () => {
    expect(await directionAt(1)).toBe("row");
  });

  it("stacks them so each label has the width of the sheet at large text", async () => {
    expect(await directionAt(2)).toBe("column");
  });
});

describe("while the list loads, again", () => {
  it("keeps the About row's place after the count, so the rows don't jump when it arrives", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    await screen.findByTestId(`${ITEMS_TEST_ID}-pending`);
    expect(screen.getByTestId(ITEM_SKELETON_ABOUT_TEST_ID, { includeHiddenElements: true })).toHaveStyle({ minHeight: MIN_TOUCH_TARGET });
  });
});
