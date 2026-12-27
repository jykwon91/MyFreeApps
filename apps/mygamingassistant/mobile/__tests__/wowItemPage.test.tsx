import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { itemHeaderLine } from "@mygamingassistant/api-client/wow/lib/itemPages/itemHeaderLine";
import { loadItemPage } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader";
import { vendorListParts } from "@mygamingassistant/api-client/wow/lib/itemPages/vendorListParts";
import { ITEM_PAGE_RESULT } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResultKind";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { ITEM_SKELETON_ABOUT_TEST_ID, ITEM_SKELETON_DIRECTIONS_TEST_ID, ITEM_SOURCE_SKELETON_BLOCKS, ITEM_TEST_ID, ITEM_TEST_IDS } from "../src/constants/wowItems";
import { propValues } from "../test-support/renderedProps";
import { renderApp } from "../test-support/renderApp";
import { serveEmptyPrices } from "../test-support/serveQuietRoutes";
import { MIN_TOUCH_TARGET } from "@platform/mobile";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail or wait for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader", () => ({
  loadItemPage: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader").loadItemPage),
}));

const PAGE = "/wow-forever/items";
const HAND_OF_JUSTICE = 11815;
const ROBE_OF_THE_ARCHMAGE = 14152;
const BLESSED_CLAYMORE = 4817;
const HUGE_OGRE_SWORD = 913;
const SAMS_TOME = 1164;
const load = jest.mocked(loadItemPage);

function setPlayer(faction: "A" | "H") {
  getWowPlatform().storage.write(PLAYER_SETTINGS_STORAGE_KEY, JSON.stringify({ faction, classId: "warlock", zoneId: null, level: null, position: null, characterSlug: null }));
}

beforeEach(() => {
  serveEmptyPrices();
  load.mockClear();
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
});

/** The names a screen shows as links or text, none of which may be a way off the phone's own pages. */
const NOT_YET = ["Crafting guide", "See who sells it on Reputation rewards", "Materials for one craft", "Buy one at the auction house", "Find an item"];

describe("an item with a dungeon boss", () => {
  it("shows its header, its tooltip block and where it drops, with its source tag", async () => {
    await renderApp(`${PAGE}/${HAND_OF_JUSTICE}`);
    const page = await loadItemPage(HAND_OF_JUSTICE);
    if (page.kind !== ITEM_PAGE_RESULT.found) throw new Error("not found");
    expect(await screen.findByRole("header", { name: "Hand of Justice" })).toBeTruthy();
    expect(screen.getByText(itemHeaderLine(page.page.item))).toBeTruthy();
    const tooltip = screen.getByTestId(ITEM_TEST_IDS.tooltip);
    expect(within(tooltip).getByText("Binds when picked up")).toBeTruthy();
    expect(within(tooltip).getByText("Item Level 58")).toBeTruthy();
    const how = screen.getByTestId(ITEM_TEST_IDS.howToGet);
    expect(within(how).getByRole("header", { name: "Dungeon drop" })).toBeTruthy();
    expect(within(how).getByText(/Emperor Dagran Thaurissan · boss/)).toBeTruthy();
    expect(within(how).getByText(/In Blackrock Depths/)).toBeTruthy();
    expect(within(how).getByRole("button", { name: "No Forever source: what this means" })).toBeTruthy();
    // The door's Directions, which the website has next to it.
    expect(within(how).getByRole("link", { name: "Directions to Blackrock Depths entrance" })).toBeTruthy();
  });

  it("has Back only the phone's own, and no link to what the phone doesn't have yet", async () => {
    await renderApp(`${PAGE}/${HAND_OF_JUSTICE}`);
    await screen.findByRole("header", { name: "Hand of Justice" });
    for (const text of NOT_YET) expect(screen.queryByText(text)).toBeNull();
    expect(screen.queryByLabelText(/^Back to/)).toBeNull();
  });

  it("puts the item's name in the header once it has loaded, and says Item before", async () => {
    let arrive: (page: Awaited<ReturnType<typeof loadItemPage>>) => void = () => undefined;
    const real = jest.requireActual<{ loadItemPage: typeof loadItemPage }>("@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader").loadItemPage;
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp(`${PAGE}/${HAND_OF_JUSTICE}`);
    await screen.findByTestId(ITEM_TEST_IDS.header);
    expect(propValues(screen.toJSON(), "title")).toContain("Item");
    await act(async () => arrive(await real(HAND_OF_JUSTICE)));
    expect(propValues(screen.toJSON(), "title")).toContain("Hand of Justice");
  });

  it("pushes to the character page from the faction line, and Back keeps the item", async () => {
    await renderApp(`${PAGE}/${BLESSED_CLAYMORE}`);
    expect(await screen.findByText("Alliance vendors and quests are listed first.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Change faction" }));
    expect(screen).toHavePathname("/wow-forever/character");
    await act(async () => router.back());
    expect(screen).toHavePathname(`${PAGE}/${BLESSED_CLAYMORE}`);
  });

  it("says Horde first for a Horde player", async () => {
    setPlayer("H");
    await renderApp(`${PAGE}/${BLESSED_CLAYMORE}`);
    expect(await screen.findByText("Horde vendors and quests are listed first.")).toBeTruthy();
  });

  it("says where the page comes from in its About row", async () => {
    await renderApp(`${PAGE}/${HAND_OF_JUSTICE}`);
    await fireEvent.press(await screen.findByRole("button", { name: ITEM_PAGE_COPY.aboutTitle }));
    expect(await screen.findByText(/read from the WoW Forever client \(build \d/)).toBeTruthy();
  });
});

describe("the faction line", () => {
  it("is left out of a page with no vendor or quest to put first", async () => {
    await renderApp(`${PAGE}/${ROBE_OF_THE_ARCHMAGE}`);
    await screen.findByRole("header", { name: "Crafted" });
    expect(screen.queryByText(/vendors and quests are listed first/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Change faction" })).toBeNull();
  });
});

describe("the header's words", () => {
  it.each([[SAMS_TOME, "Sam's Tome"], [HUGE_OGRE_SWORD, "Huge Ogre Sword"]])("item %s names itself in the header, though its page is no gear page", async (id, name) => {
    await renderApp(`${PAGE}/${id}`);
    await screen.findByRole("header", { name });
    expect(propValues(screen.toJSON(), "title")).toContain(name);
  });
});

describe("a crafted item", () => {
  it("names the recipe, who teaches it and what it takes, without a crafting guide or what depends on the recipe book", async () => {
    await renderApp(`${PAGE}/${ROBE_OF_THE_ARCHMAGE}`);
    const how = within(await screen.findByTestId(ITEM_TEST_IDS.howToGet));
    expect(await how.findByRole("header", { name: "Crafted" })).toBeTruthy();
    expect(how.getAllByText(/Robe of the Archmage/).length).toBeGreaterThan(0);
    expect(how.getByText(/Tailoring 295/)).toBeTruthy();
    expect(how.getByRole("button", { name: "Game files: what this means" })).toBeTruthy();
    expect(how.getByText(/\d+ × Bolt of Runecloth/)).toBeTruthy();
    for (const text of NOT_YET) expect(screen.queryByText(text)).toBeNull();
  });
});

describe("an item sold by vendors", () => {
  it("lists three vendors, then up to thirty, and keeps the other faction's apart", async () => {
    const page = await loadItemPage(BLESSED_CLAYMORE);
    if (page.kind !== ITEM_PAGE_RESULT.found) throw new Error("not found");
    const parts = vendorListParts(page.page.sources.sources.vendors, "A", null, false);
    expect(parts.shown.length).toBe(3);
    expect(parts.showMore).toBeGreaterThan(0);
    await renderApp(`${PAGE}/${BLESSED_CLAYMORE}`);
    const how = within(await screen.findByTestId(ITEM_TEST_IDS.howToGet));
    expect(how.getByRole("header", { name: "Sold by" })).toBeTruthy();
    expect(how.getAllByText(/ · \d+\.\d, \d+\.\d/)).toHaveLength(3);
    await fireEvent.press(how.getByRole("button", { name: `Show ${parts.showMore} more` }));
    expect(how.getAllByText(/ · \d+\.\d, \d+\.\d/).length).toBeGreaterThan(3);
    if (parts.other.length > 0) {
      await fireEvent.press(how.getByRole("button", { name: `Show ${parts.other.length} ${parts.otherName} ${parts.otherNoun}` }));
      expect(how.getByText("— you can't buy from these")).toBeTruthy();
    }
  });
});

describe("an item that isn't gear", () => {
  it("shows what it is, what it takes to buy, and the build, with no link to Reputation rewards", async () => {
    await renderApp(`${PAGE}/${SAMS_TOME}`);
    expect(await screen.findByRole("header", { name: "Sam's Tome" })).toBeTruthy();
    expect(screen.getByText("Reputation reward")).toBeTruthy();
    expect(screen.getByText("Requires Argent Dawn - Honored")).toBeTruthy();
    expect(screen.getByText(/^From the WoW Forever game files, build \d/)).toBeTruthy();
    for (const text of NOT_YET) expect(screen.queryByText(text)).toBeNull();
  });
});

describe("an item the game files haven't shown", () => {
  it("says it is a Classic item, and offers a search that replaces the screen", async () => {
    await renderApp(`${PAGE}/${HUGE_OGRE_SWORD}`);
    expect(await screen.findByRole("header", { name: "Huge Ogre Sword" })).toBeTruthy();
    expect(screen.getByText("A Classic item")).toBeTruthy();
    expect(screen.getByText(/hasn't appeared in WoW Forever's game files yet/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Search Items for “Huge Ogre Sword”" }));
    expect(screen).toHavePathname(PAGE);
    expect(screen).toHaveSearchParams(expect.objectContaining({ q: "Huge Ogre Sword" }));
    expect(await screen.findByDisplayValue("Huge Ogre Sword")).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("a link to no item", () => {
  it.each([["/not-an-item"], ["/99999999"], ["/0"]])("%s says not found, and offers the list, replacing the screen", async (tail) => {
    await renderApp(`${PAGE}${tail}`);
    expect(await screen.findByRole("header", { name: "Item not found" })).toBeTruthy();
    expect(screen.getByText("There's no item with that link.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Search Items" }));
    expect(screen).toHavePathname(PAGE);
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ q: expect.anything() }));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("never loads the 1.3 MB item list for the search", async () => {
    await renderApp(`${PAGE}/not-an-item`);
    await screen.findByRole("header", { name: "Item not found" });
    expect(screen.queryByLabelText("Find an item")).toBeNull();
  });
});

describe("while an item loads, and when it fails", () => {
  it("draws the same pieces as the loaded page", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(`${PAGE}/${HAND_OF_JUSTICE}`);
    const skeleton = await screen.findByTestId(ITEM_TEST_ID);
    for (const id of [ITEM_TEST_IDS.header, ITEM_TEST_IDS.tooltip, ITEM_TEST_IDS.howToGet]) expect(within(skeleton).getAllByTestId(id)).toHaveLength(1);
    // Each source block ends in its Directions link.
    expect(within(skeleton).getAllByTestId(ITEM_SKELETON_DIRECTIONS_TEST_ID)).toHaveLength(ITEM_SOURCE_SKELETON_BLOCKS);
    // The About row's place, so nothing jumps when the page arrives.
    expect(within(skeleton).getByTestId(ITEM_SKELETON_ABOUT_TEST_ID)).toHaveStyle({ minHeight: MIN_TOUCH_TARGET });
  });

  it("has those pieces once loaded", async () => {
    await renderApp(`${PAGE}/${HAND_OF_JUSTICE}`);
    await screen.findByRole("header", { name: "Hand of Justice" });
    for (const id of [ITEM_TEST_IDS.header, ITEM_TEST_IDS.tooltip, ITEM_TEST_IDS.howToGet]) expect(screen.getAllByTestId(id)).toHaveLength(1);
  });

  it("says it couldn't load, and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(`${PAGE}/${HAND_OF_JUSTICE}`);
    expect(await screen.findByText(ITEM_PAGE_COPY.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("header", { name: "Hand of Justice" })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("Search Items from an item the list opened", () => {
  it("returns to the Items list that is already there, with the search, instead of stacking a second one", async () => {
    await renderApp(`${PAGE}`);
    await screen.findByTestId("wow-items");
    await act(async () => router.push(`${PAGE}/${HUGE_OGRE_SWORD}`));
    await fireEvent.press(await screen.findByRole("button", { name: "Search Items for “Huge Ogre Sword”" }));
    expect(screen).toHavePathname(PAGE);
    expect(await screen.findByDisplayValue("Huge Ogre Sword")).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});
