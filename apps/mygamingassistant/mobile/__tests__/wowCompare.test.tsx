import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { FIRST_RESULT_COUNT, MORE_RESULTS_STEP, SKELETON_ROW_COUNT } from "@mygamingassistant/api-client/wow/data/itemSearchConfig";
import { COMPARE_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/useCompareSettings";
import { MAX_COMPARE_ITEMS } from "@mygamingassistant/api-client/wow/hooks/useCompareItems";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { searchItems } from "@mygamingassistant/api-client/wow/lib/itemSearch";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { ClientItemList } from "@mygamingassistant/api-client/wow/types/clientItemList";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { COMPARE_ANNOUNCE_DELAY_MS, COMPARE_MESSAGES, COMPARE_TEST_IDS } from "../src/constants/wowCompare";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { scrollIntoView } from "../src/utils/scrollIntoView";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The scroll itself needs a laid-out screen: what a test can see is that the bar asked for it.
jest.mock("../src/utils/scrollIntoView", () => ({ scrollIntoView: jest.fn() }));
// The real loader, which a test can make fail or wait for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/clientItemsLoader", () => ({
  loadClientItems: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/clientItemsLoader").loadClientItems),
  prefetchClientItems: jest.fn(),
}));

const PAGE = "/wow-forever/compare";
const load = jest.mocked(loadClientItems);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const LIONHEART = 12640;
const DARK_IRON = 11604;
let list: ClientItemList;

const nameOf = (id: number) => list.byId.get(id)!.name;
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const contains = (text: string) => new RegExp(escaped(text));
const HIDDEN = { includeHiddenElements: true };
const card = (position: number) => screen.getAllByTestId(COMPARE_TEST_IDS.card)[position - 1];

function saveSettings(settings: object) {
  getWowPlatform().storage.write(COMPARE_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

async function open() {
  await renderApp(PAGE);
  await screen.findByTestId(COMPARE_TEST_IDS.screen);
}

/** Searches in the sheet for item `position` and taps the result `id`. */
async function searchAndPick(position: number, query: string, id: number) {
  await openSearch(position);
  await fireEvent.changeText(await within(card(position)).findByLabelText(COMPARE_COPY.searchNameLabel), query);
  const rows = await within(card(position)).findAllByRole("button", { name: new RegExp(`^${escaped(nameOf(id))}, `) });
  await fireEvent.press(rows[0]);
}

async function openSearch(position: number) {
  await fireEvent.press(within(card(position)).getByRole("button", { name: COMPARE_COPY.searchPlaceholder(`item ${position}`) }));
}

async function pasteInto(position: number, text: string) {
  await fireEvent.press(within(card(position)).getByRole("radio", { name: "Paste text" }));
  await fireEvent.changeText(within(card(position)).getByLabelText(COMPARE_COPY.textLabel), text);
  await fireEvent.press(within(card(position)).getByRole("button", { name: COMPARE_COPY.readText }));
}

beforeAll(async () => {
  list = await jest.requireActual<{ loadClientItems: () => Promise<ClientItemList> }>("@mygamingassistant/api-client/wow/lib/clientItemsLoader").loadClientItems();
});

beforeEach(() => {
  load.mockClear();
  announce.mockClear();
  saveSettings({ classId: "warrior", specId: "arms", bracket: "level60", currentHitPct: null });
});

describe("opening Item Compare", () => {
  it("is in the WoW menu, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Item Compare, Score two or more items for your class and spec\./ }));
    expect(await screen.findByTestId(COMPARE_TEST_IDS.screen)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts with the settings, the disclaimer, two empty cards, an empty result and the footer", async () => {
    await open();
    expect(screen.getByTestId(COMPARE_TEST_IDS.settings)).toBeTruthy();
    expect(screen.getByText(COMPARE_COPY.disclaimerTitle)).toBeTruthy();
    expect(screen.getAllByTestId(COMPARE_TEST_IDS.card)).toHaveLength(2);
    expect(within(screen.getByTestId(COMPARE_TEST_IDS.result)).getByText(COMPARE_COPY.resultEmpty)).toBeTruthy();
    expect(within(screen.getByTestId(COMPARE_TEST_IDS.resultBar)).getByText(COMPARE_MESSAGES.resultBarEmpty)).toBeTruthy();
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    expect(await screen.findByTestId(COMPARE_TEST_IDS.clientData)).toHaveTextContent(contains(`Client build ${list.clientBuild}.`));
  });
});

describe("the settings", () => {
  it("asks for the hit % only at level 60, and keeps the choice on the phone", async () => {
    saveSettings({ classId: "warrior", specId: "arms", bracket: "leveling", currentHitPct: null });
    await open();
    expect(screen.queryByLabelText(new RegExp(`^${escaped(COMPARE_COPY.hitPctLabel)}`))).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Level 60" }));
    expect(screen.getByLabelText(new RegExp(`^${escaped(COMPARE_COPY.hitPctLabel)}`))).toBeTruthy();
    expect(JSON.parse(getWowPlatform().storage.read(COMPARE_SETTINGS_STORAGE_KEY)!)).toMatchObject({ bracket: "level60" });
  });

  it("offers the class's specs and resets the spec on a new class", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: /^Class/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Mage" }));
    expect(JSON.parse(getWowPlatform().storage.read(COMPARE_SETTINGS_STORAGE_KEY)!)).toMatchObject({ classId: "mage", specId: "leveling" });
    await fireEvent.press(screen.getByRole("button", { name: /^Spec/ }));
    expect(screen.getByRole("radio", { name: COMPARE_COPY.levelingSpec })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Fire" })).toBeTruthy();
  });
});

describe("adding items", () => {
  it("searches the game files in a sheet, picks one, and shows it on the card with its icon and numbers", async () => {
    await open();
    await searchAndPick(1, "lionheart", LIONHEART);
    const first = card(1);
    expect(within(first).getByTestId(COMPARE_TEST_IDS.picked)).toHaveTextContent(contains(nameOf(LIONHEART)));
    expect(within(first).getByRole("button", { name: COMPARE_COPY.changeItem })).toBeTruthy();
    expect(within(first).getByText(COMPARE_COPY.sourceLabels.database)).toBeTruthy();
    expect(within(first).getByText(COMPARE_COPY.gameFilesMayDiffer)).toBeTruthy();
    expect(within(first).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
    expect(within(first).getByTestId(COMPARE_TEST_IDS.detailsSummary, HIDDEN)).toHaveTextContent(/^Head · \d+ stats?$/);
    expect(announce).toHaveBeenCalledWith(COMPARE_COPY.selected(nameOf(LIONHEART)), expect.anything());
  });

  it("puts an icon on every result row and says how many match", async () => {
    await open();
    await openSearch(1);
    await fireEvent.changeText(await screen.findByLabelText(COMPARE_COPY.searchNameLabel), "lionheart");
    const rows = await screen.findAllByTestId(COMPARE_TEST_IDS.searchRow);
    for (const row of rows) expect(within(row).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getByText(/^\d+ items? match$/)).toBeTruthy();
  });

  it("asks for two letters before searching, with an example before anything is typed", async () => {
    await open();
    await openSearch(1);
    expect(await screen.findByText(/^Type the item's name, like /)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(COMPARE_COPY.searchNameLabel), "l");
    expect(await screen.findByText(COMPARE_COPY.searchTooShort(2))).toBeTruthy();
  });

  it("says when nothing matches, and falls back to entering the item by hand with what was typed", async () => {
    await open();
    await openSearch(1);
    await fireEvent.changeText(await screen.findByLabelText(COMPARE_COPY.searchNameLabel), "zzzz qqqq");
    expect(await screen.findByText(COMPARE_COPY.noMatches("zzzz qqqq"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: COMPARE_MESSAGES.searchClose }));
    await fireEvent.press(within(card(1)).getByRole("button", { name: COMPARE_COPY.enterByHand }));
    expect(within(card(1)).getByDisplayValue("zzzz qqqq")).toBeTruthy();
    expect(within(card(1)).getByRole("button", { name: /^Slot/ })).toBeTruthy();
  });

  it("hides items the class can't use, says how many, and shows them on request", async () => {
    await open();
    await openSearch(1);
    const restricted = list.items.find((each) => each.classes !== null && !each.classes.includes("warrior") && list.items.filter((other) => other.name === each.name).length === 1)!;
    await fireEvent.changeText(await screen.findByLabelText(COMPARE_COPY.searchNameLabel), restricted.name);
    expect(await screen.findByText(COMPARE_COPY.hiddenByClass(1, "Warrior"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: COMPARE_COPY.showHidden }));
    expect(await screen.findByRole("button", { name: new RegExp(`^${escaped(restricted.name)}, `) })).toBeTruthy();
  });

  it("shows the first matches, then more a step at a time with the count left", async () => {
    await open();
    const total = searchItems(list, "helm", { slot: null, usableBy: "warrior", bracket: "level60" }).items.length;
    expect(total).toBeGreaterThan(FIRST_RESULT_COUNT + MORE_RESULTS_STEP);
    await openSearch(1);
    await fireEvent.changeText(await screen.findByLabelText(COMPARE_COPY.searchNameLabel), "helm");
    await screen.findAllByTestId(COMPARE_TEST_IDS.searchRow);
    expect(screen.getAllByTestId(COMPARE_TEST_IDS.searchRow)).toHaveLength(FIRST_RESULT_COUNT);
    await fireEvent.press(screen.getByRole("button", { name: COMPARE_COPY.showMore(total - FIRST_RESULT_COUNT) }));
    expect(screen.getAllByTestId(COMPARE_TEST_IDS.searchRow)).toHaveLength(FIRST_RESULT_COUNT + MORE_RESULTS_STEP);
  });

  it("reads pasted tooltip text and opens the details when nothing in it was a stat", async () => {
    await open();
    await pasteInto(1, "Strong Helm\n+20 Strength\n+5 Intellect");
    expect(within(card(1)).getByDisplayValue("Strong Helm")).toBeTruthy();
    expect(within(card(1)).getByText(COMPARE_COPY.sourceLabels.text)).toBeTruthy();
    expect(within(card(1)).queryByText(COMPARE_COPY.statsHeading)).toBeNull();
    await pasteInto(2, "Plain Thing");
    expect(within(card(2)).getByText(COMPARE_COPY.noStats)).toBeTruthy();
  });

  it("keeps the edits when the same item is picked again, and says when two cards hold the same item", async () => {
    await open();
    await searchAndPick(1, "lionheart", LIONHEART);
    await fireEvent.press(within(card(1)).getByRole("button", { name: /^Details of item 1/ }));
    await fireEvent.changeText(within(card(1)).getByLabelText(COMPARE_COPY.armorLabel), "600");
    await fireEvent.press(within(card(1)).getByRole("button", { name: COMPARE_COPY.changeItem }));
    expect(screen.getByDisplayValue("lionheart")).toBeTruthy();
    const rows = await screen.findAllByRole("button", { name: new RegExp(`^${nameOf(LIONHEART)}, `) });
    await fireEvent.press(rows[0]);
    expect(within(card(1)).getByDisplayValue("600")).toBeTruthy();
    await searchAndPick(2, "lionheart", LIONHEART);
    expect(within(card(2)).getByText(new RegExp(COMPARE_COPY.sameAsItem(1)))).toBeTruthy();
  });

  it("adds items up to the most, and removes down to two", async () => {
    await open();
    for (let count = 3; count <= MAX_COMPARE_ITEMS; count++) await fireEvent.press(screen.getByRole("button", { name: /^Add another item/ }));
    expect(screen.getAllByTestId(COMPARE_TEST_IDS.card)).toHaveLength(MAX_COMPARE_ITEMS);
    expect(screen.queryByRole("button", { name: /^Add another item/ })).toBeNull();
    await fireEvent.press(within(card(MAX_COMPARE_ITEMS)).getByRole("button", { name: COMPARE_COPY.removeItem(`item ${MAX_COMPARE_ITEMS}`) }));
    expect(screen.getAllByTestId(COMPARE_TEST_IDS.card)).toHaveLength(MAX_COMPARE_ITEMS - 1);
    for (let count = MAX_COMPARE_ITEMS - 1; count > 2; count--) await fireEvent.press(within(card(count)).getByRole("button", { name: COMPARE_COPY.removeItem(`item ${count}`) }));
    expect(screen.getAllByTestId(COMPARE_TEST_IDS.card)).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /^Remove item/ })).toBeNull();
  });
});

describe("editing an item's numbers", () => {
  it("marks an edited number, says what the game files had, and puts them back on Reset", async () => {
    await open();
    await searchAndPick(1, "lionheart", LIONHEART);
    const armor = list.byId.get(LIONHEART)!.armor!;
    await fireEvent.press(within(card(1)).getByRole("button", { name: /^Details of item 1/ }));
    await fireEvent.changeText(within(card(1)).getByLabelText(COMPARE_COPY.armorLabel), String(armor + 35));
    expect(within(card(1)).getByText(COMPARE_COPY.sourceEdited)).toBeTruthy();
    expect(within(card(1)).getByLabelText(`${COMPARE_COPY.edited}${COMPARE_COPY.editedWas(COMPARE_COPY.armorAmount(armor))}`)).toBeTruthy();
    await fireEvent.press(within(card(1)).getByRole("button", { name: /^Details of item 1/ }));
    expect(within(card(1)).getByTestId(COMPARE_TEST_IDS.detailsSummary, HIDDEN)).toHaveTextContent(/1 edited$/);
    await fireEvent.press(within(card(1)).getByRole("button", { name: /^Details of item 1/ }));
    await fireEvent.press(within(card(1)).getByRole("button", { name: COMPARE_COPY.resetToGameFiles }));
    expect(within(card(1)).getByDisplayValue(String(armor))).toBeTruthy();
    expect(within(card(1)).getByText(COMPARE_COPY.sourceLabels.database)).toBeTruthy();
  });

  it("adds, changes and removes a stat", async () => {
    await open();
    await pasteInto(1, "Strong Helm\n+20 Strength");
    await fireEvent.press(within(card(1)).getByRole("button", { name: /^Details of item 1/ }));
    expect(within(card(1)).getAllByTestId(COMPARE_TEST_IDS.statRow)).toHaveLength(1);
    await fireEvent.press(within(card(1)).getByRole("button", { name: COMPARE_COPY.addStat }));
    expect(within(card(1)).getAllByTestId(COMPARE_TEST_IDS.statRow)).toHaveLength(2);
    await fireEvent.press(within(card(1)).getByRole("button", { name: COMPARE_COPY.removeStat("Strength", "Strong Helm") }));
    expect(within(card(1)).getAllByTestId(COMPARE_TEST_IDS.statRow)).toHaveLength(1);
  });

  it("takes a negative stat without an error, as some items carry", async () => {
    await open();
    await pasteInto(1, "Odd Helm\n+10 Stamina");
    await fireEvent.press(within(card(1)).getByRole("button", { name: /^Details of item 1/ }));
    await pasteInto(2, "Plain Helm\n+3 Stamina");
    await fireEvent.changeText(within(card(1)).getByLabelText(COMPARE_COPY.statAmountLabel("Stamina")), "-5");
    expect(within(card(1)).getByDisplayValue("-5")).toBeTruthy();
    expect(within(card(1)).queryByText(/^Enter a number/)).toBeNull();
    // The minus reaches the score: the item with -5 Stamina scores below the one with +3.
    const result = screen.getByTestId(COMPARE_TEST_IDS.result);
    expect(within(result).getByRole("header", { name: "Plain Helm is the better pick" })).toBeTruthy();
    const stamina = within(result).getAllByTestId(COMPARE_TEST_IDS.breakdownLine).find((line) => within(line).queryByRole("header", { name: "Stamina" }));
    expect(within(stamina!).getByText(/^-5 = -\d+\.\d pts$/)).toBeTruthy();
  });
});

describe("the result", () => {
  it("names the better item, ranks both, shows a block per stat and announces the winner once it settles", async () => {
    await open();
    await searchAndPick(1, "lionheart", LIONHEART);
    await searchAndPick(2, "dark iron", DARK_IRON);
    const headline = `${nameOf(LIONHEART)} is the better pick`;
    const result = screen.getByTestId(COMPARE_TEST_IDS.result);
    const heading = within(result).getByRole("header", { name: headline });
    // The winner's icon is before its name, in the result and in the bar.
    expect(within(heading.parent!).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
    const barHeadline = within(screen.getByTestId(COMPARE_TEST_IDS.resultBar)).getByText(headline);
    expect(within(barHeadline.parent!).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
    expect(within(result).getAllByTestId(COMPARE_TEST_IDS.rankedRow)).toHaveLength(2);
    expect(within(result).getAllByTestId(COMPARE_TEST_IDS.breakdownLine).length).toBeGreaterThan(0);
    expect(within(screen.getByTestId(COMPARE_TEST_IDS.resultBar)).getByRole("button", { name: COMPARE_MESSAGES.showResult })).toBeTruthy();
    await act(async () => jest.advanceTimersByTimeAsync(COMPARE_ANNOUNCE_DELAY_MS + 5));
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/is the better pick$/), expect.anything());
  });

  it("says a repeated notice again, not only when its words change", async () => {
    await open();
    await pasteInto(1, "Strong Helm\n+20 Strength");
    await pasteInto(1, "Strong Helm\n+20 Strength");
    const notice = COMPARE_MESSAGES.readNotice("item 1");
    expect(announce.mock.calls.filter(([said]) => said === notice)).toHaveLength(2);
  });

  it("scrolls the full result into view from the bar", async () => {
    await open();
    await pasteInto(1, "Strong Helm\n+20 Strength");
    await pasteInto(2, "Sturdy Helm\n+5 Strength");
    await fireEvent.press(within(screen.getByTestId(COMPARE_TEST_IDS.resultBar)).getByRole("button", { name: COMPARE_MESSAGES.showResult }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("puts an icon on every item name in the breakdown, and marks the best line in words", async () => {
    await open();
    await pasteInto(1, "Strong Helm\n+20 Strength\n+5 Intellect");
    await pasteInto(2, "Sturdy Helm\n+5 Strength\n+10 Stamina");
    const result = screen.getByTestId(COMPARE_TEST_IDS.result);
    expect(within(result).getByRole("header", { name: "Strong Helm is the better pick" })).toBeTruthy();
    expect(within(result).getAllByText(/\(not scored\)/).length).toBeGreaterThan(0);
    expect(within(result).getByText(/Pawn Classic Era scale — Arms Warrior/)).toBeTruthy();
    const strength = within(result).getAllByTestId(COMPARE_TEST_IDS.breakdownLine).find((line) => within(line).queryByRole("header", { name: "Strength" }));
    expect(within(strength!).getAllByText(COMPARE_MESSAGES.best)).toHaveLength(1);
    expect(within(strength!).getByText(/^\+20 = /)).toBeTruthy();
  });
});

describe("the item list", () => {
  it("draws the rows' outline while it loads, then the rows", async () => {
    let finish: (value: ClientItemList) => void = () => undefined;
    load.mockReturnValueOnce(new Promise<ClientItemList>((resolve) => (finish = resolve)));
    await open();
    await openSearch(1);
    expect(await screen.findAllByTestId(COMPARE_TEST_IDS.searchSkeletonRow)).toHaveLength(SKELETON_ROW_COUNT);
    expect(screen.getByText(COMPARE_COPY.searchStatusLoading)).toBeTruthy();
    await act(async () => finish(list));
    expect(await screen.findByText(/^Type the item's name, like /)).toBeTruthy();
    expect(screen.queryByTestId(COMPARE_TEST_IDS.searchSkeleton)).toBeNull();
  });

  it("says it could not load, retries in place, and offers pasting the text instead", async () => {
    load.mockRejectedValueOnce(new Error("offline"));
    await open();
    await openSearch(1);
    expect(await screen.findByText(COMPARE_COPY.listLoadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: COMPARE_MESSAGES.retry }));
    expect(await screen.findByText(/^Type the item's name, like /)).toBeTruthy();
    expect(screen.queryByText(COMPARE_COPY.listLoadError)).toBeNull();
  });

  it("goes to pasting text from the load error", async () => {
    load.mockRejectedValueOnce(new Error("offline"));
    await open();
    await openSearch(1);
    await fireEvent.press(await screen.findByRole("button", { name: COMPARE_MESSAGES.pasteInstead }));
    expect(within(card(1)).getByLabelText(COMPARE_COPY.textLabel)).toBeTruthy();
    expect(within(card(1)).getByRole("radio", { name: "Paste text" })).toBeChecked();
  });
});
