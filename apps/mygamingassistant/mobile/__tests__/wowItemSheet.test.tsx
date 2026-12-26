import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { loadItemTooltip } from "@mygamingassistant/api-client/wow/lib/itemPages/itemTooltipLoader";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { Keyboard, StyleSheet, Text } from "react-native";
import { ITEM_MESSAGES, ITEM_SHEET_TEST_IDS, ITEM_TEST_IDS } from "../src/constants/wowItems";
import ItemNameLink from "../src/features/wow/items/ItemNameLink";
import ItemSheet from "../src/features/wow/items/ItemSheet";
import { MIN_TOUCH_TARGET } from "@platform/mobile";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/itemPages/itemTooltipLoader", () => ({
  ...jest.requireActual("@mygamingassistant/api-client/wow/lib/itemPages/itemTooltipLoader"),
  loadItemTooltip: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/itemPages/itemTooltipLoader").loadItemTooltip),
}));

/** The page sheet reports that it has finished closing through its Modal's onDismiss, which only an iPhone sends. */
const mockModal: { onDismiss?: () => void } = {};
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: ({ visible, onDismiss, children }: { visible: boolean; onDismiss?: () => void; children: unknown }) => {
    if (onDismiss) mockModal.onDismiss = onDismiss;
    return visible ? children : null;
  },
}));

const GEAR = 11815;
const GEAR_NAME = "Hand of Justice";
const OTHER_GEAR = 4817;
const RECIPE_ITEM = 14488;
const OTHER_ITEM = 1164;
const NO_SUCH_ITEM = 2;
const real = jest.requireActual<{ loadItemTooltip: typeof loadItemTooltip }>("@mygamingassistant/api-client/wow/lib/itemPages/itemTooltipLoader").loadItemTooltip;
const load = jest.mocked(loadItemTooltip);

/** A screen with one item's name on it, which is also a page of items. */
function renderNameOn(path: string, itemId: number, name: string) {
  const Page = () => (
    <>
      <Text>page {path}</Text>
      <ItemNameLink itemId={itemId} name={name} />
    </>
  );
  return renderRouter({ index: Page, "wow-forever/items/[id]": Page, "wow-forever/index": Page }, { initialUrl: path });
}

/** The sheet is the only thing the page draws while it is open, so its words are looked for on the whole screen. */
const sheet = () => screen;
const sheetIsOpen = () => screen.queryByText(ITEM_MESSAGES.sheetClose) !== null;
const open = async () => fireEvent.press(await screen.findByTestId(ITEM_SHEET_TEST_IDS.link));

beforeEach(() => {
  load.mockClear();
  load.mockImplementation(real);
});

describe("an item's name", () => {
  it("is a button at least a touch target square that says what it does", async () => {
    await renderNameOn("/", GEAR, GEAR_NAME);
    const link = await screen.findByRole("button", { name: /^Hand of Justice/ });
    expect(link.props.accessibilityHint).toBe(ITEM_MESSAGES.nameHint);
    expect(link).toHaveStyle({ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET });
  });

  it("takes its quality colour, and says its quality aloud, once the icon map has loaded", async () => {
    await renderNameOn("/", GEAR, GEAR_NAME);
    expect(await screen.findByRole("button", { name: `${GEAR_NAME}, ${QUALITY_LABELS.rare}` })).toBeTruthy();
    const text = within(screen.getByRole("button", { name: /^Hand of Justice/ })).getByText(GEAR_NAME);
    expect(text.props.style).toMatchObject({ color: expect.stringMatching(/^#/) });
    expect(JSON.stringify(text.props.style)).not.toContain("foreground");
  });

  it("puts the keyboard away before it opens the sheet", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await renderNameOn("/", GEAR, GEAR_NAME);
    await open();
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });
});

describe("the details sheet", () => {
  it("shows a gear item's tooltip, without what a vendor charges", async () => {
    await renderNameOn("/", GEAR, GEAR_NAME);
    expect(sheetIsOpen()).toBe(false);
    await open();
    expect(await sheet().findByText("Binds when picked up")).toBeTruthy();
    expect(sheet().getByText("Item Level 58")).toBeTruthy();
    expect(sheet().getByRole("header", { name: GEAR_NAME })).toBeTruthy();
    expect(sheet().queryByText(/^Vendor price/)).toBeNull();
  });

  it("stands a skeleton in until the item's stats arrive", async () => {
    let arrive: () => void = () => undefined;
    load.mockImplementationOnce((id) => new Promise((resolve) => (arrive = () => resolve(real(id)))));
    await renderNameOn("/", OTHER_GEAR, "Blessed Claymore");
    await open();
    expect(sheet().getByTestId(ITEM_SHEET_TEST_IDS.skeleton)).toBeTruthy();
    await act(async () => arrive());
    expect(await sheet().findByText(/^Item Level/)).toBeTruthy();
    expect(sheet().queryByTestId(ITEM_SHEET_TEST_IDS.skeleton)).toBeNull();
  });

  it("spaces its skeleton like the tooltip it stands in for", async () => {
    let arrive: () => void = () => undefined;
    load.mockImplementationOnce((id) => new Promise((resolve) => (arrive = () => resolve(real(id)))));
    await renderNameOn("/", 3556, "Dread Mage Hat");
    await open();
    const skeleton = sheet().getByTestId(ITEM_SHEET_TEST_IDS.skeleton);
    const gap = StyleSheet.flatten(skeleton.props.style).gap;
    await act(async () => arrive());
    await sheet().findByText(/^Item Level/);
    expect(StyleSheet.flatten(sheet().getByTestId(ITEM_TEST_IDS.tooltip).props.style).gap).toBe(gap);
  });

  it("shows a recipe item from its profession's data", async () => {
    await renderNameOn("/", RECIPE_ITEM, "Pattern: Runecloth Boots");
    await open();
    const recipe = within(await screen.findByTestId(ITEM_SHEET_TEST_IDS.recipe));
    expect(recipe.getByText(/^Requires Tailoring/)).toBeTruthy();
    expect(recipe.getByText(/^Use: Teaches you how to make/)).toBeTruthy();
  });

  it("shows a reward item that is no gear", async () => {
    await renderNameOn("/", OTHER_ITEM, "Sam's Tome");
    await open();
    expect(await screen.findByLabelText(ITEM_PAGE_COPY.otherDescriptionLabel)).toBeTruthy();
  });

  it("says when the Forever files have no stats for the item", async () => {
    await renderNameOn("/", NO_SUCH_ITEM, "Nothing");
    await open();
    expect(await sheet().findByText(ITEM_PAGE_COPY.tooltipMissing)).toBeTruthy();
  });

  it("says the stats couldn't load, and its Try again loads them for real", async () => {
    load.mockRejectedValueOnce(new Error("offline"));
    await renderNameOn("/", 809, "Bloodrazor");
    await open();
    expect(await sheet().findByText(ITEM_MESSAGES.statsLoadError)).toBeTruthy();
    expect(sheet().queryByText(/Hover/)).toBeNull();
    await fireEvent.press(sheet().getByRole("button", { name: ITEM_MESSAGES.retry }));
    expect(load).toHaveBeenCalledTimes(2);
    expect(await sheet().findByText(/^Item Level/)).toBeTruthy();
    expect(sheet().queryByText(ITEM_MESSAGES.statsLoadError)).toBeNull();
  });
});

describe("See how to get it", () => {
  const dismissed = async () => act(async () => mockModal.onDismiss?.());

  it("closes the sheet, and goes to the item's page only once it has finished closing", async () => {
    await renderNameOn("/", GEAR, GEAR_NAME);
    await open();
    await fireEvent.press(await sheet().findByRole("button", { name: ITEM_MESSAGES.seeHowToGet }));
    expect(sheetIsOpen()).toBe(false);
    expect(screen).toHavePathname("/");
    await dismissed();
    expect(screen).toHavePathname(`/wow-forever/items/${GEAR}`);
  });

  it("forgets a push the sheet never finished when it is opened again", async () => {
    await renderNameOn("/", GEAR, GEAR_NAME);
    await open();
    await fireEvent.press(await sheet().findByRole("button", { name: ITEM_MESSAGES.seeHowToGet }));
    // The sheet is opened again before it reported that it had closed.
    await open();
    await dismissed();
    expect(screen).toHavePathname("/");
  });

  it("goes once, and Back returns to where the name was", async () => {
    await renderNameOn("/", GEAR, GEAR_NAME);
    await open();
    await fireEvent.press(await sheet().findByRole("button", { name: ITEM_MESSAGES.seeHowToGet }));
    await dismissed();
    await dismissed();
    await act(async () => (await import("expo-router")).router.back());
    expect(screen).toHavePathname("/");
  });

  it("is left out on that item's own page, and offered on another's", async () => {
    await renderNameOn(`/wow-forever/items/${GEAR}`, GEAR, GEAR_NAME);
    await open();
    expect(await sheet().findByText("Binds when picked up")).toBeTruthy();
    expect(sheet().queryByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeNull();
  });

  it("is offered for another item than the page's", async () => {
    await renderNameOn(`/wow-forever/items/${GEAR}`, OTHER_GEAR, "Blessed Claymore");
    await open();
    expect(await sheet().findByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeTruthy();
  });

  it("is offered for a reward item that is no gear, which has a page", async () => {
    await renderNameOn("/", OTHER_ITEM, "Sam's Tome");
    await open();
    expect(await sheet().findByLabelText(ITEM_PAGE_COPY.otherDescriptionLabel)).toBeTruthy();
    expect(sheet().getByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeTruthy();
  });

  it("is not offered for an item with no tooltip, whose page would say it isn't found", async () => {
    await renderNameOn("/", NO_SUCH_ITEM, "Nothing");
    await open();
    expect(await sheet().findByText(ITEM_PAGE_COPY.tooltipMissing)).toBeTruthy();
    expect(sheet().queryByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeNull();
  });

  it("is not offered for a recipe item", async () => {
    await renderNameOn("/", RECIPE_ITEM, "Pattern: Runecloth Boots");
    await open();
    await screen.findByTestId(ITEM_SHEET_TEST_IDS.recipe);
    expect(sheet().queryByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeNull();
  });

  it("is not offered while the stats load, or when they couldn't", async () => {
    let arrive: () => void = () => undefined;
    load.mockImplementationOnce((id) => new Promise((resolve) => (arrive = () => resolve(real(id)))));
    await renderNameOn("/", 14152, "Robe of the Archmage");
    await open();
    expect(sheet().getByTestId(ITEM_SHEET_TEST_IDS.skeleton)).toBeTruthy();
    expect(sheet().queryByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeNull();
    await act(async () => arrive());
    expect(await sheet().findByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeTruthy();
  });

  it("is not offered when the stats failed to load, and comes once Try again has loaded them", async () => {
    load.mockRejectedValueOnce(new Error("offline"));
    await renderNameOn("/", 18043, "Coal Miner Boots");
    await open();
    expect(await sheet().findByText(ITEM_MESSAGES.statsLoadError)).toBeTruthy();
    expect(sheet().queryByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeNull();
    await fireEvent.press(sheet().getByRole("button", { name: ITEM_MESSAGES.retry }));
    expect(await sheet().findByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeTruthy();
  });
});

describe("what a screen adds to the sheet", () => {
  it("is drawn under the tooltip, even for an item with no stats, and above the action", async () => {
    const Page = () => (
      <ItemSheet isOpen itemId={GEAR} name={GEAR_NAME} onRequestClose={() => undefined}>
        <Text>Market value 1g</Text>
      </ItemSheet>
    );
    await renderRouter({ index: Page }, { initialUrl: "/" });
    const added = await screen.findByText("Market value 1g");
    expect(await sheet().findByText("Binds when picked up")).toBeTruthy();
    const order = JSON.stringify(screen.toJSON());
    expect(order.indexOf("Binds when picked up")).toBeLessThan(order.indexOf("Market value 1g"));
    expect(order.indexOf("Market value 1g")).toBeLessThan(order.indexOf(ITEM_MESSAGES.seeHowToGet));
    expect(added).toBeTruthy();
  });

  it("is drawn for an item with no stats, which has no action", async () => {
    const Page = () => (
      <ItemSheet isOpen itemId={NO_SUCH_ITEM} name="Nothing" onRequestClose={() => undefined}>
        <Text>Market value 1g</Text>
      </ItemSheet>
    );
    await renderRouter({ index: Page }, { initialUrl: "/" });
    expect(await screen.findByText(ITEM_PAGE_COPY.tooltipMissing)).toBeTruthy();
    expect(screen.getByText("Market value 1g")).toBeTruthy();
    expect(screen.queryByRole("button", { name: ITEM_MESSAGES.seeHowToGet })).toBeNull();
  });
});
