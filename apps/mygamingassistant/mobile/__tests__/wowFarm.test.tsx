import { describeDisenchant, describeSkinning } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { FARM_MATERIAL_NOTES, FARM_TEXT, SHOWN_FARM_MOBS } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { buildFarmPlan } from "@mygamingassistant/api-client/wow/lib/farm/buildFarmPlan";
import { farmChipLabel, farmFitMobs, farmLeftOutSummary, farmNoneFitText, farmRankedIntro, farmRecipeSkillText } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import { farmVerdict } from "@mygamingassistant/api-client/wow/lib/farm/farmVerdict";
import { loadFarmData } from "@mygamingassistant/api-client/wow/lib/farm/loadFarmData";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { configureWowPlatform, getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { FarmData } from "@mygamingassistant/api-client/wow/types/farm/farmData";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import ReactNative, { AccessibilityInfo } from "react-native";
import { FARM_ANNOUNCE_DELAY_MS, FARM_MESSAGES, FARM_TEST_IDS } from "../src/constants/wowFarm";
import { RECIPES_TEST_ID, RECIPES_TEST_IDS } from "../src/constants/wowRecipes";
import { phoneWowPlatform } from "../src/lib/wowPlatform/phoneWowPlatform";
import { store } from "../src/lib/store";
import { scrollIntoView } from "../src/utils/scrollIntoView";
import { renderApp } from "../test-support/renderApp";
import { serveEmptyPrices } from "../test-support/serveQuietRoutes";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("../src/utils/scrollIntoView", () => ({ scrollIntoView: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const ROBE = "tailoring:18458";
const farmPage = (key: string, extra = "") => `/wow-forever/recipes/farm?r=${encodeURIComponent(key)}${extra}`;
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let data: FarmData;

const cards = () => screen.getAllByTestId(FARM_TEST_IDS.material);
const cardOf = (name: string) => {
  const card = cards().find((each) => within(each).queryByRole("header", { name }));
  if (!card) throw new Error(`no section for ${name}`);
  return card;
};
const planOf = (key: string): FarmMaterial[] => buildFarmPlan({ entry: data.entries.find((e) => e.key === key)!, data, faction: FACTION.alliance });
const materialOf = (key: string, name: string): FarmMaterial => planOf(key).find((m) => m.name === name)!;
const savePlayer = (patch: Record<string, unknown> = {}) =>
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: null, characterSlug: null, zoneId: null, position: null, ...patch });

async function open(path: string) {
  await renderApp(path);
  await screen.findByTestId(FARM_TEST_IDS.header, HIDDEN);
}

beforeAll(async () => {
  configureWowPlatform(phoneWowPlatform);
  data = await loadFarmData();
});

beforeEach(() => {
  serveEmptyPrices();
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  savePlayer();
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  jest.mocked(scrollIntoView).mockClear();
});

describe("reaching the page from a recipe", () => {
  it("opens from an open recipe with a link in it, and Back to the recipe returns to that recipe", async () => {
    await renderApp("/wow-forever/recipes?q=Robe of the Void&p=tailoring");
    await screen.findByTestId(RECIPES_TEST_IDS.detail);
    await fireEvent.press(screen.getByRole("button", { name: FARM_MESSAGES.recipeLinkLabel }));
    expect(await screen.findByTestId(FARM_TEST_IDS.screen)).toBeTruthy();
    expect(screen).toHaveSearchParams({ r: ROBE });
    expect(within(screen.getByTestId(FARM_TEST_IDS.header)).getByRole("header", { name: "Robe of the Void" })).toBeTruthy();
    expect(within(screen.getByTestId(FARM_TEST_IDS.header)).getByText(farmRecipeSkillText(data.entries.find((e) => e.key === ROBE)!), HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: FARM_TEXT.back }));
    expect(await screen.findByTestId(RECIPES_TEST_ID)).toBeTruthy();
    expect(screen.queryByTestId(FARM_TEST_IDS.screen, HIDDEN)).toBeNull();
    expect(screen.getByTestId(RECIPES_TEST_IDS.detail)).toBeTruthy();
  });

  it("has no link in a recipe with nothing to farm", async () => {
    const bare = data.entries.filter((e) => e.reagents.length === 0);
    expect(bare.length).toBeGreaterThan(0);
    await renderApp(`/wow-forever/recipes?q=${bare[0].name}&p=${bare[0].profession}`);
    await screen.findByTestId(RECIPES_TEST_IDS.detail);
    expect(screen.queryByTestId(FARM_TEST_IDS.recipeLink)).toBeNull();
  });
});

describe("a recipe's materials", () => {
  it("gives every material its own section, each with an icon, and a chip for it with how to get it", async () => {
    await open(farmPage(ROBE));
    const plan = planOf(ROBE);
    expect(cards()).toHaveLength(plan.length);
    expect(screen.getAllByTestId(FARM_TEST_IDS.navChip)).toHaveLength(plan.length);
    for (const card of cards()) expect(within(card).getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    for (const chip of screen.getAllByTestId(FARM_TEST_IDS.navChip)) expect(within(chip).getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    for (const material of plan) {
      expect(screen.getByRole("button", { name: new RegExp(`^${farmChipLabel(material)}, `) })).toBeTruthy();
      expect(within(cardOf(material.name)).getByTestId(FARM_TEST_IDS.verdict)).toHaveTextContent(farmVerdict(material, { faction: FACTION.alliance, zoneId: null, level: null }, false), { exact: false });
    }
  });

  it("brings a material's section to the top from its chip and from the crafted material's ingredient", async () => {
    await open(farmPage(ROBE));
    await fireEvent.press(screen.getByRole("button", { name: /^Demonic Rune ×20, / }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    await fireEvent.press(within(cardOf("Viridian Dye")).getByRole("button", { name: FARM_MESSAGES.goToIngredient("Stranglevine") }));
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it("ranks the mobs by drop chance: five first, the rest on Show all, and the kills the first one takes", async () => {
    await open(farmPage(ROBE));
    const rune = materialOf(ROBE, "Demonic Rune");
    const card = within(cardOf("Demonic Rune"));
    expect(card.getByText(farmRankedIntro(rune.need, rune.drop!.mobs[0]))).toBeTruthy();
    expect(card.getAllByTestId(FARM_TEST_IDS.mob)).toHaveLength(SHOWN_FARM_MOBS);
    await fireEvent.press(card.getByRole("button", { name: /^Show all \d+$/ }));
    expect(card.getAllByTestId(FARM_TEST_IDS.mob)).toHaveLength(rune.drop!.mobs.length);
  });

  it("flags a drop rate far above the rest", async () => {
    await open(farmPage(ROBE));
    expect(within(cardOf("Essence of Undeath")).getByText(FARM_TEXT.outlier)).toBeTruthy();
  });

  it("links a material another page says more about, and opens it", async () => {
    await open(farmPage(ROBE));
    const note = FARM_MATERIAL_NOTES[249274];
    expect(within(cardOf("Stranglevine")).getByText(note.text)).toBeTruthy();
    await fireEvent.press(within(cardOf("Stranglevine")).getByRole("link", { name: note.linkLabel }));
    expect(screen).toHaveSearchParams({ p: "herbalism" });
  });

  it("lists the ways to get a skinned or disenchanted material", async () => {
    await open(farmPage("tailoring:12045"));
    const leather = materialOf("tailoring:12045", "Light Leather");
    const card = within(cardOf("Light Leather"));
    expect(card.getByText(describeSkinning(leather.sources.skinning!))).toBeTruthy();
  });

  it("tells a disenchant", async () => {
    await open(farmPage("tailoring:1257431"));
    const shard = materialOf("tailoring:1257431", "Large Radiant Shard");
    expect(within(cardOf("Large Radiant Shard")).getByText(describeDisenchant(shard.sources.disenchant!))).toBeTruthy();
  });

  it("opens the mobs left out of the ranking, and says how many and why", async () => {
    await open(farmPage(ROBE));
    const [material] = planOf(ROBE).filter((m) => m.drop && m.drop.others.length > 0 && m.drop.mobs.length > 0);
    const summary = farmLeftOutSummary(material.drop!);
    const card = within(cardOf(material.name));
    const name = `${FARM_TEXT.otherMobs}: ${summary}`;
    const before = card.queryAllByTestId(FARM_TEST_IDS.mob).length;
    await fireEvent.press(card.getByRole("button", { name, expanded: false }));
    expect(card.getByRole("button", { name, expanded: true })).toBeTruthy();
    expect(card.getAllByTestId(FARM_TEST_IDS.mob)).toHaveLength(before + material.drop!.others.length);
    for (const other of material.drop!.others.slice(0, 3)) expect(card.getAllByText(new RegExp(`^${other.name} \\(`)).length).toBeGreaterThan(0);
  });

  it("shows a crafted material's ingredients, each with a button down to its own section", async () => {
    await open(farmPage(ROBE));
    const dye = materialOf(ROBE, "Viridian Dye");
    expect(dye.expanded).toBe(true);
    const craft = within(within(cardOf("Viridian Dye")).getByTestId(FARM_TEST_IDS.craft));
    for (const reagent of dye.craft!.reagents) {
      expect(craft.getByLabelText(`${reagent.count} ${reagent.name}`)).toBeTruthy();
      expect(craft.getByRole("button", { name: FARM_MESSAGES.goToIngredient(reagent.name) })).toBeTruthy();
    }
  });

  it("folds the ingredients of a material that is cheaper to buy behind 'What goes into it'", async () => {
    const entry = data.entries.find((each) => planOf(each.key).some((m) => m.craft && !m.expanded))!;
    const folded = planOf(entry.key).find((m) => m.craft && !m.expanded)!;
    await open(farmPage(entry.key));
    const craft = within(within(cardOf(folded.name)).getByTestId(FARM_TEST_IDS.craft));
    expect(craft.queryByRole("button", { name: FARM_MESSAGES.goToIngredient(folded.craft!.reagents[0].name) })).toBeNull();
    await fireEvent.press(craft.getByRole("button", { name: FARM_MESSAGES.whatGoesIn, expanded: false }));
    expect(craft.getByRole("button", { name: FARM_MESSAGES.whatGoesIn, expanded: true })).toBeTruthy();
    for (const reagent of folded.craft!.reagents) expect(craft.getByLabelText(`${reagent.count} ${reagent.name}`)).toBeTruthy();
  });

  it("never gives two rows the same key", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    await open(farmPage(ROBE));
    await fireEvent.press(within(cardOf("Demonic Rune")).getByRole("button", { name: /^Show all \d+$/ }));
    expect(error.mock.calls.filter(([message]) => String(message).includes("same key"))).toEqual([]);
    error.mockRestore();
  });
});

describe("the faction, the level and only the mobs you can farm", () => {
  it("asks for a level before offering the switch", async () => {
    await open(farmPage(ROBE));
    expect(within(screen.getByTestId(FARM_TEST_IDS.player)).getByText(FARM_TEXT.levelHint)).toBeTruthy();
    expect(screen.queryByRole("switch", { name: FARM_TEXT.fitsLevel })).toBeNull();
  });

  it("leaves out the mobs too high for the level, keeps it in the route and says so once the taps stop", async () => {
    savePlayer({ level: 10 });
    await open(farmPage(ROBE));
    await act(async () => jest.advanceTimersByTimeAsync(FARM_ANNOUNCE_DELAY_MS + 5));
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("switch", { name: FARM_TEXT.fitsLevel }));
    expect(screen).toHaveSearchParams({ r: ROBE, fit: "1" });
    const rune = materialOf(ROBE, "Demonic Rune");
    expect(farmFitMobs(rune.drop!.mobs, 10, true)).toHaveLength(0);
    expect(within(cardOf("Demonic Rune")).getByText(farmNoneFitText(rune.drop!, 10))).toBeTruthy();
    await act(async () => jest.advanceTimersByTimeAsync(FARM_ANNOUNCE_DELAY_MS + 5));
    expect(announce).toHaveBeenLastCalledWith(FARM_MESSAGES.fitsOn(10), { queue: true });
    await fireEvent.press(screen.getByRole("switch", { name: FARM_TEXT.fitsLevel }));
    await act(async () => jest.advanceTimersByTimeAsync(FARM_ANNOUNCE_DELAY_MS + 5));
    expect(announce).toHaveBeenLastCalledWith(FARM_MESSAGES.fitsOff, { queue: true });
    expect(screen).toHaveSearchParams({ r: ROBE });
  });

  it("opens with the switch on when the route says so", async () => {
    savePlayer({ level: 10 });
    await open(farmPage(ROBE, "&fit=1"));
    expect(screen.getByRole("switch", { name: FARM_TEXT.fitsLevel, checked: true })).toBeTruthy();
  });

  it("treats any other value of the switch's parameter as off", async () => {
    savePlayer({ level: 10 });
    await open(farmPage(ROBE, "&fit=yes"));
    expect(screen.getByRole("switch", { name: FARM_TEXT.fitsLevel, checked: false })).toBeTruthy();
  });
});

describe("a link that names no recipe", () => {
  it.each([farmPage("tailoring:0"), "/wow-forever/recipes/farm"])("%s says so and offers the recipe search", async (path) => {
    await renderApp(path);
    expect(await screen.findByTestId(FARM_TEST_IDS.notFound)).toBeTruthy();
    expect(screen.getByText(FARM_TEXT.notFound)).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: FARM_TEXT.search }));
    expect(await screen.findByTestId(RECIPES_TEST_ID)).toBeTruthy();
  });
});

describe("jumping to a material", () => {
  const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => undefined);
  const HANDLE = 7;
  // The test renderer has no native views to hand out a handle for.
  beforeEach(() => {
    focus.mockClear();
    jest.spyOn(ReactNative, "findNodeHandle").mockReturnValue(HANDLE);
  });
  afterEach(() => jest.mocked(ReactNative.findNodeHandle).mockRestore());

  it("scrolls to its card and moves the screen reader there, from a chip", async () => {
    await open(farmPage(ROBE));
    const [chip] = screen.getAllByTestId(FARM_TEST_IDS.navChip);
    await fireEvent.press(chip);
    expect(scrollIntoView).toHaveBeenCalled();
    expect(focus.mock.calls).toEqual([[HANDLE]]);
  });

  it("does the same from an ingredient's button", async () => {
    await open(farmPage(ROBE));
    await fireEvent.press(within(cardOf("Viridian Dye")).getByRole("button", { name: FARM_MESSAGES.goToIngredient("Stranglevine") }));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(focus.mock.calls).toEqual([[HANDLE]]);
  });
});

describe("the chips", () => {
  it("are touch targets named with what they show", async () => {
    await open(farmPage(ROBE));
    for (const chip of screen.getAllByTestId(FARM_TEST_IDS.navChip)) {
      expect(chip.props.accessibilityLabel).toMatch(/×\d/);
      expect(chip.props.accessibilityHint).toBe(FARM_MESSAGES.jumpHint);
    }
  });
});
