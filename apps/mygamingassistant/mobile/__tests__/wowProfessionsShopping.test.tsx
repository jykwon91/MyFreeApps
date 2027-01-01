import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { resolveRoute } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { shoppingListText } from "@mygamingassistant/api-client/wow/crafting/shoppingList";
import { shoppingLineSource, shoppingView } from "@mygamingassistant/api-client/wow/crafting/shoppingView";
import { CRAFTING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingGuide";
import { CRAFTING_ROUTES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingRoutes";
import { ENCHANTING_LOOT_RULES, LOOT_CALL_LABEL, LOOT_RULES_TIP } from "@mygamingassistant/api-client/wow/data/professions/crafting/disenchantOrSell";
import { makerOf } from "@mygamingassistant/api-client/wow/crafting/shoppingList";
import { describeDisenchant, matLineSummary, unknownMat } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { matSourcePlan } from "@mygamingassistant/api-client/wow/crafting/matSourcePlan";
import { MAT_SOURCE_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/matSourceText";
import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { CRAFT_SKILL_STORAGE_KEY } from "@mygamingassistant/api-client/wow/lib/professions/savedSkill";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import { SHOPPING_SCOPE, type ShoppingScope } from "@mygamingassistant/api-client/wow/types/shopping/shoppingScope";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../src/constants/wowProfessions";
import { store } from "../src/lib/store";
import { makeItSentence } from "../src/utils/makeItSentence";
import { escapeRegExp } from "../test-support/escapeRegExp";
import { renderApp } from "../test-support/renderApp";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";
import { priceList } from "../test-support/wowPriceFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ loadCraftingData: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const PAGE = "/wow-forever/professions";
const realLoad = jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData").loadCraftingData as typeof loadCraftingData;
const clipboard = jest.mocked(Clipboard.setStringAsync);
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
let restore = () => undefined as void;

const LINEN_PRICES = priceList([
  [2589, 50, "Linen Cloth"],
  [2320, 100, "Coarse Thread"],
  [2996, 200, "Bolt of Linen Cloth"],
]);

async function open(path: string, prices: FakeRoute = offline) {
  restore = swapArchive(memoryArchive());
  serve({ "GET /wow/prices": prices, "GET /wow/prices/refresh": ok(refreshState()) });
  await renderApp(path);
}

/** The list the phone shows without prices, worked out from the same data and the same shared view. */
async function craftView(profession: CraftingProfession, skill: number | null, scope: ShoppingScope) {
  const data = await realLoad(profession);
  const place: CraftPlace = { sources: data.sources, faction: FACTION.alliance, zoneId: null, level: null, file: data.file, vendors: { faction: FACTION.alliance, here: null, zoneById: new Map() } };
  const entries = resolveRoute(CRAFTING_ROUTES[profession], new Map(data.file.recipes.map((r) => [r.spell, r])), data.trainerSkills);
  return { place, view: shoppingView(entries, skill, scope, place, CRAFTING_GUIDES[profession].label, null) };
}

async function openList() {
  const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.shopping, HIDDEN);
  await fireEvent.press(within(section).getByRole("button", { name: new RegExp(`^${SHOPPING_TEXT.title}, `) }));
  return section;
}

beforeEach(() => {
  const storage = getWowPlatform().storage;
  storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  storage.remove(CRAFT_SKILL_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  clipboard.mockReset();
  clipboard.mockResolvedValue(true);
  jest.mocked(loadCraftingData).mockReset();
  jest.mocked(loadCraftingData).mockImplementation(realLoad);
});
afterEach(() => restore());

describe("the shopping list", () => {
  it("is shut under its first items, and makes no material row until it is opened", async () => {
    const { view } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    await open(`${PAGE}?p=tailoring`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.shopping, HIDDEN);
    expect(within(section).getByTestId(`${PROFESSIONS_TEST_IDS.shopping}-summary`, HIDDEN)).toHaveTextContent(`${view.top}…`);
    expect(screen.queryAllByTestId(new RegExp(`^${PROFESSIONS_TEST_IDS.material}-`), HIDDEN)).toHaveLength(0);
  });

  it("opens to every material with its count, and says how each is best got", async () => {
    const { view, place } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    await open(`${PAGE}?p=tailoring`);
    await openList();
    const rows = screen.getAllByTestId(new RegExp(`^${PROFESSIONS_TEST_IDS.material}-\\d+$`), HIDDEN);
    expect(rows).toHaveLength(view.list.buy.length);
    for (const line of view.list.buy) {
      const row = screen.getByTestId(`${PROFESSIONS_TEST_IDS.material}-${line.id}`, HIDDEN);
      expect(within(row).getByText(`${line.count} ${line.name}`, HIDDEN)).toBeTruthy();
    }
    const [first] = view.list.buy;
    expect(within(screen.getByTestId(`${PROFESSIONS_TEST_IDS.material}-${first.id}`, HIDDEN)).getByText(shoppingLineSource(first, place), { exact: false, ...HIDDEN })).toBeTruthy();
  });

  it("names the first three items, and no more, in its closed line", async () => {
    const { view } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    const [first, second, third, fourth] = view.list.buy;
    expect(fourth).toBeDefined();
    await open(`${PAGE}?p=tailoring`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.shopping, HIDDEN);
    const line = [first, second, third].map((item) => `${item.count} ${item.name}`).join(", ");
    expect(within(section).getByTestId(`${PROFESSIONS_TEST_IDS.shopping}-summary`, HIDDEN)).toHaveTextContent(new RegExp(`^${escapeRegExp(line)}…$`));
  });

  it("opens a material to where it comes from, and shuts it again", async () => {
    const { view } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    const [first] = view.list.buy;
    await open(`${PAGE}?p=tailoring`);
    await openList();
    const row = screen.getByTestId(`${PROFESSIONS_TEST_IDS.material}-${first.id}`, HIDDEN);
    expect(within(row).queryByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN)).toBeNull();
    await fireEvent.press(within(row).getByRole("button", { name: new RegExp(`^${first.count} ${first.name}`) }));
    expect(within(row).getByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN)).toBeTruthy();
    await fireEvent.press(within(row).getByRole("button", { name: new RegExp(`^${first.count} ${first.name}`) }));
    expect(within(row).queryByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN)).toBeNull();
  });

  it("lists what is left from your skill, or the whole route from the toggle", async () => {
    const mine = await craftView("tailoring", 100, SHOPPING_SCOPE.mine);
    const all = await craftView("tailoring", 100, SHOPPING_SCOPE.all);
    expect(mine.view.list.buy.length).toBeLessThan(all.view.list.buy.length);
    await open(`${PAGE}?p=tailoring&skill=100`);
    await openList();
    const count = () => screen.getAllByTestId(new RegExp(`^${PROFESSIONS_TEST_IDS.material}-\\d+$`), HIDDEN).length;
    await waitFor(() => expect(count()).toBe(mine.view.list.buy.length));
    const scope = screen.getByTestId(PROFESSIONS_TEST_IDS.shoppingScope, HIDDEN);
    expect(within(scope).getByRole("radio", { name: SHOPPING_TEXT.fromSkill(100) })).toBeChecked();
    await fireEvent.press(within(scope).getByRole("radio", { name: SHOPPING_TEXT.wholeRoute }));
    await waitFor(() => expect(count()).toBe(all.view.list.buy.length));
    expect(screen.getByText(SHOPPING_TEXT.footnote(null), HIDDEN)).toBeTruthy();
  });

  it("offers no scope without a skill", async () => {
    await open(`${PAGE}?p=tailoring`);
    await openList();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.shoppingScope, HIDDEN)).toBeNull();
  });

  it("says nothing is left, and offers no copy, once your skill is past the end of the route", async () => {
    const { view } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    await open(`${PAGE}?p=tailoring&skill=${view.end}`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.shopping, HIDDEN);
    expect(within(section).getByTestId(`${PROFESSIONS_TEST_IDS.shopping}-summary`, HIDDEN)).toHaveTextContent(SHOPPING_TEXT.nothingLeft);
    await fireEvent.press(within(section).getByRole("button", { name: new RegExp(`^${SHOPPING_TEXT.title}, `) }));
    expect(within(section).getByText(SHOPPING_TEXT.past(view.end), HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.shoppingCopy, HIDDEN)).toBeNull();
  });

  it("copies the list with where to get each item, and says so", async () => {
    const { view, place } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    await open(`${PAGE}?p=tailoring`);
    await openList();
    await fireEvent.press(screen.getByRole("button", { name: SHOPPING_TEXT.copy }));
    await waitFor(() => expect(clipboard).toHaveBeenCalledWith(shoppingListText(view.list, (line) => shoppingLineSource(line, place))));
    expect(await screen.findByText(PROFESSIONS_MESSAGES.shoppingCopied)).toBeTruthy();
  });

  it("says when the phone won't copy it", async () => {
    clipboard.mockRejectedValue(new Error("refused"));
    await open(`${PAGE}?p=tailoring`);
    await openList();
    await fireEvent.press(screen.getByRole("button", { name: SHOPPING_TEXT.copy }));
    expect(await screen.findByText(PROFESSIONS_MESSAGES.shoppingCopyFailed)).toBeTruthy();
  });

  it("prices each line and adds them up from the auction house, leaving out what has no price", async () => {
    await open(`${PAGE}?p=tailoring`, ok(LINEN_PRICES));
    await waitFor(() => expect(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).toHaveTextContent(/Estimated cost to/));
    await openList();
    expect(screen.getByTestId(PROFESSIONS_TEST_IDS.shoppingTotal, HIDDEN)).toHaveTextContent(/^All of it at auction prices: ~.*, not counting \d+ items? with no auction price\.$/);
    expect(screen.getAllByText("(no auction price)", HIDDEN).length).toBeGreaterThan(0);
  });
});

/** Opens the shopping list and one material's row, and returns that row's panel. */
async function openMaterial(id: number, name: string) {
  await openList();
  const row = screen.getByTestId(`${PROFESSIONS_TEST_IDS.material}-${id}`, HIDDEN);
  await fireEvent.press(within(row).getByRole("button", { name: new RegExp(`^\\d+ ${name}`) }));
  return within(row).getByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN);
}

describe("where a material comes from", () => {
  it("says how to disenchant it, and where that is done in the game", async () => {
    const { view, place } = await craftView("enchanting", null, SHOPPING_SCOPE.mine);
    const dust = view.list.buy.find((l) => matSourcePlan(l.id, place, "Enchanting").sources.disenchant)!;
    await open(`${PAGE}?p=enchanting`);
    const panel = await openMaterial(dust.id, dust.name);
    const { disenchant } = matSourcePlan(dust.id, place, "Enchanting").sources;
    expect(within(panel).getByText(describeDisenchant(disenchant!), { exact: false, ...HIDDEN })).toBeTruthy();
    expect(within(panel).getByText(MAT_SOURCE_TEXT.disenchantHow, { exact: false, ...HIDDEN })).toBeTruthy();
  });

  it("sends you to a player of another profession for what only they make", async () => {
    const { view, place } = await craftView("enchanting", null, SHOPPING_SCOPE.mine);
    const rod = view.list.buy.find((l) => matSourcePlan(l.id, place, "Enchanting").askMaker)!;
    await open(`${PAGE}?p=enchanting`);
    const panel = await openMaterial(rod.id, rod.name);
    expect(within(panel).getByText(MAT_SOURCE_TEXT.askMaker(rod.madeBy!), HIDDEN)).toBeTruthy();
  });

  it("lists where to skin a hide, and who else makes it", async () => {
    const { view, place } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    const hide = view.list.buy.find((l) => matSourcePlan(l.id, place, "Tailoring").sources.skinning)!;
    await open(`${PAGE}?p=tailoring`);
    const panel = await openMaterial(hide.id, hide.name);
    expect(within(panel).getByText(/^Skin beasts level /, HIDDEN)).toBeTruthy();
    expect(within(panel).getByText(MAT_SOURCE_TEXT.askMaker(hide.madeBy!), HIDDEN)).toBeTruthy();
  });

  it("says how to make it yourself when your own profession can, though it is skinned", async () => {
    const { view, place } = await craftView("leatherworking", null, SHOPPING_SCOPE.mine);
    const leather = view.list.buy.find((l) => matSourcePlan(l.id, place, "Leatherworking").alsoMake)!;
    await open(`${PAGE}?p=leatherworking`);
    const panel = await openMaterial(leather.id, leather.name);
    expect(within(panel).getByText(new RegExp(`^${MAT_SOURCE_TEXT.alsoMake} with .+: \\d+ .+ each\\.$`), HIDDEN)).toBeTruthy();
  });
});

describe("the materials in a route row", () => {
  it("say how each is best got, and open to where to get it", async () => {
    const { view, place } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    const linen = view.list.buy.find((l) => l.id === 2589)!;
    await open(`${PAGE}?p=tailoring`);
    const [row] = await screen.findAllByTestId(PROFESSIONS_TEST_IDS.row, HIDDEN);
    expect(within(row).getByText(matLineSummary(linen.id, place, "Tailoring", 1), HIDDEN)).toBeTruthy();
    expect(within(row).queryByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN)).toBeNull();
    await fireEvent.press(within(row).getByRole("button", { name: PROFESSIONS_MESSAGES.whereToGet("Linen Cloth") }));
    expect(within(row).getByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN)).toBeTruthy();
    await fireEvent.press(within(row).getByRole("button", { name: PROFESSIONS_MESSAGES.whereToGet("Linen Cloth") }));
    expect(within(row).queryByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN)).toBeNull();
  });

  it("says how a material with two ways to get it is best got, in one way only", async () => {
    const { view, place } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    const hide = view.list.buy.find((l) => matLineSummary(l.id, place, "Tailoring", 1) !== matLineSummary(l.id, place, "Tailoring", 2))!;
    expect(hide).toBeDefined();
    await open(`${PAGE}?p=tailoring`);
    const rows = await screen.findAllByTestId(PROFESSIONS_TEST_IDS.row, HIDDEN);
    const row = rows.find((each) => within(each).queryByRole("button", { name: PROFESSIONS_MESSAGES.whereToGet(hide.name) }))!;
    expect(row).toBeDefined();
    expect(within(row).getByText(matLineSummary(hide.id, place, "Tailoring", 1), HIDDEN)).toBeTruthy();
    expect(within(row).queryByText(matLineSummary(hide.id, place, "Tailoring", 2), HIDDEN)).toBeNull();
  });

  it("opens a bolt the route makes to how it is made, from what", async () => {
    const { place } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    await open(`${PAGE}?p=tailoring`);
    const rows = await screen.findAllByTestId(PROFESSIONS_TEST_IDS.row, HIDDEN);
    const row = rows.find((each) => within(each).queryByRole("button", { name: PROFESSIONS_MESSAGES.whereToGet("Bolt of Linen Cloth") }))!;
    await fireEvent.press(within(row).getByRole("button", { name: PROFESSIONS_MESSAGES.whereToGet("Bolt of Linen Cloth") }));
    const maker = makerOf(2996, place.file.recipes)!;
    const sentence = `${MAT_SOURCE_TEXT.youMake} with ${maker.name}: ${maker.reagents.map((r) => `${r.count} ${r.name}`).join(" + ")} each. ${MAT_SOURCE_TEXT.materialsOnList}`;
    expect(within(row).getByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN)).toHaveTextContent(sentence);
  });

  it("gives a bolt the route makes only that sentence: no sources to buy, farm or ask for", async () => {
    const { place } = await craftView("tailoring", null, SHOPPING_SCOPE.mine);
    expect(matSourcePlan(2996, place, "Tailoring").makeOnly).toBe(true);
    await open(`${PAGE}?p=tailoring`);
    const rows = await screen.findAllByTestId(PROFESSIONS_TEST_IDS.row, HIDDEN);
    const row = rows.find((each) => within(each).queryByRole("button", { name: PROFESSIONS_MESSAGES.whereToGet("Bolt of Linen Cloth") }))!;
    await fireEvent.press(within(row).getByRole("button", { name: PROFESSIONS_MESSAGES.whereToGet("Bolt of Linen Cloth") }));
    const panel = within(row).getByTestId(PROFESSIONS_TEST_IDS.materialSources, HIDDEN);
    const maker = makerOf(2996, place.file.recipes);
    expect(panel).toHaveTextContent(new RegExp(`^${escapeRegExp(`${makeItSentence(maker, MAT_SOURCE_TEXT.youMake)} ${MAT_SOURCE_TEXT.materialsOnList}`)}$`));
    expect(within(panel).queryByText(MAT_SOURCE_TEXT.disenchantHow, { exact: false, ...HIDDEN })).toBeNull();
    expect(within(panel).queryByText(MAT_SOURCE_TEXT.alsoMake, { exact: false, ...HIDDEN })).toBeNull();
    expect(within(panel).queryByText(unknownMat(2996), HIDDEN)).toBeNull();
  });
});

describe("the route's loading outline", () => {
  it("holds a place for the shopping list, then gives way to it", async () => {
    let arrive: (data: Awaited<ReturnType<typeof loadCraftingData>>) => void = () => {};
    jest.mocked(loadCraftingData).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    await open(`${PAGE}?p=tailoring`);
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.shoppingSkeleton, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.shopping, HIDDEN)).toBeNull();
    arrive(await realLoad("tailoring"));
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.shopping, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.shoppingSkeleton, HIDDEN)).toBeNull();
  });
});

describe("disenchant or sell", () => {
  it("lists each kind of loot in order with what to do, on Enchanting", async () => {
    await open(`${PAGE}?p=enchanting`);
    const loot = await screen.findByTestId(PROFESSIONS_TEST_IDS.loot, HIDDEN);
    ENCHANTING_LOOT_RULES.forEach((rule, index) => {
      const row = within(loot).getByTestId(`${PROFESSIONS_TEST_IDS.lootRule}-${rule.id}`, HIDDEN);
      expect(within(row).getByText(`${index + 1}. ${rule.when}`, HIDDEN)).toBeTruthy();
      expect(within(row).getByText(LOOT_CALL_LABEL[rule.call], HIDDEN)).toBeTruthy();
      expect(within(row).getByText(rule.why, HIDDEN)).toBeTruthy();
    });
    expect(within(loot).getByText(LOOT_RULES_TIP, HIDDEN)).toBeTruthy();
  });

  it("is only on the guide that has loot rules", async () => {
    await open(`${PAGE}?p=tailoring`);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN);
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.loot, HIDDEN)).toBeNull();
  });
});
