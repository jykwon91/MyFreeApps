import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { resolveRoute } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { itemCountsText, specQuestsFor, specQuestText } from "@mygamingassistant/api-client/wow/crafting/specQuests";
import { CAMP_BLUEPRINT_DROPS } from "@mygamingassistant/api-client/wow/data/professions/crafting/campBlueprintDrops";
import { CAMP_OBJECTS_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/campObjectsText";
import { CRAFTING_ROUTES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingRoutes";
import { CRAFTING_SPECS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingSpecs";
import { SPEC_ROW_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/specRowText";
import { TRANSMUTES_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/transmutesText";
import { FIRST_VENDOR_GROUPS, RECIPE_VENDOR_TEXT, RECIPE_VENDORS_SECTION } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { campRecipes } from "@mygamingassistant/api-client/wow/lib/campObjects/campRecipes";
import { loadZoneById } from "@mygamingassistant/api-client/wow/gathering/loadZoneById";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { playerPoint } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorDistance";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { CRAFT_SKILL_STORAGE_KEY } from "@mygamingassistant/api-client/wow/lib/professions/savedSkill";
import { craftVendorRecipes, routeTeachingItems, withRoute } from "@mygamingassistant/api-client/wow/lib/recipeVendors/collectVendorRecipes";
import { groupRecipeVendors, otherFactionOnly } from "@mygamingassistant/api-client/wow/lib/recipeVendors/groupRecipeVendors";
import { nearestBuys } from "@mygamingassistant/api-client/wow/lib/recipeVendors/nearestBuys";
import { buyLineDetail, distanceText, offerSummary, otherFactionName, setLocationText } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { SEGMENT_ROLE } from "@platform/mobile";
import { PROFESSIONS_TEST_IDS } from "../src/constants/wowProfessions";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ loadCraftingData: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const PAGE = "/wow-forever/professions";
const realLoad = jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData").loadCraftingData as typeof loadCraftingData;
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
const NO_LOCATION: VendorPlace = { faction: FACTION.alliance, here: null, zoneById: new Map() };
const PROFESSIONS_WITH_VENDORS: readonly CraftingProfession[] = ["tailoring", "enchanting", "alchemy", "blacksmithing", "leatherworking", "engineering", "firstaid"];
let restore = () => undefined as void;

async function open(path: string) {
  restore = swapArchive(memoryArchive());
  serve({ "GET /wow/prices": offline, "GET /wow/prices/refresh": ok(refreshState()) });
  await renderApp(path);
}

beforeEach(() => {
  const storage = getWowPlatform().storage;
  storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  storage.remove(CRAFT_SKILL_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  jest.mocked(loadCraftingData).mockReset();
  jest.mocked(loadCraftingData).mockImplementation(realLoad);
});
afterEach(() => restore());

async function vendorGroups(profession: CraftingProfession) {
  const data = await realLoad(profession);
  const entries = resolveRoute(CRAFTING_ROUTES[profession], new Map(data.file.recipes.map((r) => [r.spell, r])), data.trainerSkills);
  const recipes = withRoute(craftVendorRecipes(data.file.recipes, data.sources), routeTeachingItems(entries));
  return { data, entries, recipes, groups: groupRecipeVendors(recipes, NO_LOCATION), theirsOnly: otherFactionOnly(recipes, NO_LOCATION) };
}

describe("recipe vendors", () => {
  it("lists the first vendors best trip first, and the rest on Show all", async () => {
    const { groups } = await vendorGroups("tailoring");
    expect(groups.yours.length).toBeGreaterThan(FIRST_VENDOR_GROUPS);
    await open(`${PAGE}?p=tailoring`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN);
    expect(within(section).getAllByTestId(PROFESSIONS_TEST_IDS.vendorGroup, HIDDEN)).toHaveLength(FIRST_VENDOR_GROUPS);
    expect(within(section).getByText(groups.yours[0]!.vendor.name, HIDDEN)).toBeTruthy();
    await fireEvent.press(within(section).getByRole("button", { name: RECIPE_VENDOR_TEXT.showAll(groups.yours.length) }));
    expect(within(section).getAllByTestId(PROFESSIONS_TEST_IDS.vendorGroup, HIDDEN)).toHaveLength(groups.yours.length);
    expect(within(section).queryByRole("button", { name: RECIPE_VENDOR_TEXT.showAll(groups.yours.length) })).toBeNull();
  });

  it("keeps the other faction's vendors behind their own button", async () => {
    const { groups } = await vendorGroups("tailoring");
    await open(`${PAGE}?p=tailoring`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN);
    const faction = otherFactionName(FACTION.alliance);
    expect(groups.other.length).toBeGreaterThan(0);
    const before = within(section).getAllByTestId(PROFESSIONS_TEST_IDS.vendorGroup, HIDDEN).length;
    await fireEvent.press(within(section).getByRole("button", { name: RECIPE_VENDOR_TEXT.showOther(groups.other.length, faction) }));
    expect(within(section).getAllByTestId(PROFESSIONS_TEST_IDS.vendorGroup, HIDDEN)).toHaveLength(before + groups.other.length);
    expect(within(section).getByText(RECIPE_VENDOR_TEXT.otherVendorsHeading(faction), { ...HIDDEN, exact: false })).toBeTruthy();
  });

  it("says which recipes only the other faction's vendors sell", async () => {
    const withTheirsOnly = await Promise.all(PROFESSIONS_WITH_VENDORS.map(async (profession) => ({ profession, ...(await vendorGroups(profession)) })));
    const found = withTheirsOnly.find((each) => each.theirsOnly.length > 0);
    expect(found).toBeDefined();
    await open(`${PAGE}?p=${found!.profession}`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN);
    const note = RECIPE_VENDOR_TEXT.otherFactionOnly(otherFactionName(FACTION.alliance), found!.theirsOnly.map((r) => r.name));
    expect(within(section).getByText(note, HIDDEN)).toBeTruthy();
  });

  it("opens the vendor holding a route recipe and leaves the others shut", async () => {
    const { groups } = await vendorGroups("tailoring");
    const shown = groups.yours.slice(0, FIRST_VENDOR_GROUPS);
    expect(shown.some((g) => g.onRoute > 0)).toBe(true);
    expect(shown.some((g) => g.onRoute === 0)).toBe(true);
    await open(`${PAGE}?p=tailoring`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN);
    const cards = within(section).getAllByTestId(PROFESSIONS_TEST_IDS.vendorGroup, HIDDEN);
    shown.forEach((group, index) => {
      const offers = within(cards[index]!).queryAllByTestId(PROFESSIONS_TEST_IDS.vendorOffer, HIDDEN);
      expect(offers).toHaveLength(group.onRoute > 0 ? group.offers.length : 0);
      expect(within(cards[index]!).getByText(offerSummary(group), HIDDEN)).toBeTruthy();
    });
    expect(within(section).getAllByText(RECIPE_VENDOR_TEXT.onRoute, HIDDEN).length).toBeGreaterThan(0);
  });

  it("asks for your location, as one link with the whole sentence, when distances cannot be measured", async () => {
    await open(`${PAGE}?p=tailoring`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN);
    expect(within(section).getByRole("link", { name: setLocationText() })).toBeTruthy();
    expect(within(section).getByText(RECIPE_VENDORS_SECTION.intro, HIDDEN)).toBeTruthy();
  });

  it("sorts by distance from where you are, and says how far each vendor is", async () => {
    const { groups: unlocated, recipes, entries, data } = await vendorGroups("tailoring");
    const stand = unlocated.yours[unlocated.yours.length - 1]!.vendor;
    const zoneById = await loadZoneById();
    const place: VendorPlace = { faction: FACTION.alliance, here: playerPoint(zoneById, stand.zoneId, { x: stand.x, y: stand.y }), zoneById };
    const { yours } = groupRecipeVendors(recipes, place);
    expect(yours.map((g) => g.key)).not.toEqual(unlocated.yours.map((g) => g.key));
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 60, characterSlug: null, zoneId: stand.zoneId, position: { x: stand.x, y: stand.y } });
    await open(`${PAGE}?p=tailoring`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN);
    await waitFor(() => expect(within(section).queryByRole("link", { name: setLocationText() })).toBeNull());
    const cards = within(section).getAllByTestId(PROFESSIONS_TEST_IDS.vendorGroup, HIDDEN);
    const shown = yours.slice(0, FIRST_VENDOR_GROUPS);
    expect(cards).toHaveLength(shown.length);
    shown.forEach((group, index) => {
      expect(within(cards[index]!).getByText(group.vendor.name, HIDDEN)).toBeTruthy();
      expect(within(cards[index]!).getByText(distanceText(group.yards)!, HIDDEN)).toBeTruthy();
    });
    const buys = entries.flatMap((entry) =>
      entry.kind === "craft" && entry.learn.kind === "item" ? [{ itemId: entry.learn.itemId, name: entry.learn.item, sources: data.sources.recipe(entry.learn.itemId) }] : [],
    );
    const near = nearestBuys(buys, place).flatMap((line) => (line.kind === "vendor" ? [line] : []));
    expect(near.length).toBeGreaterThan(0);
    expect((await screen.findAllByText(buyLineDetail(near[0]!.near.vendor, near[0]!.buy.sources.price, near[0]!.near.yards), HIDDEN)).length).toBeGreaterThan(0);
  });

  it("puts the nearest vendor to buy the pattern on the recipe's route row", async () => {
    const { data, entries } = await vendorGroups("tailoring");
    const lines = entries.flatMap((entry) => {
      if (entry.kind !== "craft" || entry.learn.kind !== "item") return [];
      return nearestBuys([{ itemId: entry.learn.itemId, name: entry.learn.item, sources: data.sources.recipe(entry.learn.itemId) }], NO_LOCATION);
    });
    const bought = lines.flatMap((line) => (line.kind === "vendor" ? [line] : []));
    expect(bought.length).toBeGreaterThan(0);
    await open(`${PAGE}?p=tailoring`);
    const found = await screen.findAllByTestId(PROFESSIONS_TEST_IDS.buyLine, HIDDEN);
    expect(found.length).toBeGreaterThanOrEqual(bought.length);
    const first = bought[0]!;
    expect(screen.getAllByText(buyLineDetail(first.near.vendor, first.buy.sources.price, first.near.yards), HIDDEN).length).toBeGreaterThan(0);
  });

  it("holds a place for the vendors while the recipes load, then gives way to them", async () => {
    let arrive: (data: Awaited<ReturnType<typeof loadCraftingData>>) => void = () => {};
    jest.mocked(loadCraftingData).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    await open(`${PAGE}?p=tailoring`);
    expect((await screen.findAllByTestId(PROFESSIONS_TEST_IDS.vendorsSkeleton, HIDDEN)).length).toBeGreaterThan(0);
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN)).toBeNull();
    arrive(await realLoad("tailoring"));
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.vendorsSkeleton, HIDDEN)).toBeNull();
  });
});

describe("transmutes", () => {
  it("lists Alchemy's transmutes, and no other profession's", async () => {
    await open(`${PAGE}?p=alchemy`);
    const list = await screen.findByTestId(PROFESSIONS_TEST_IDS.transmutes, HIDDEN);
    expect(within(list).getByText(TRANSMUTES_TEXT.intro, HIDDEN)).toBeTruthy();
    expect(within(list).getByText("Transmute: Iron to Gold", { ...HIDDEN, exact: false })).toBeTruthy();
  });

  it("is not on Tailoring", async () => {
    await open(`${PAGE}?p=tailoring`);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN);
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.transmutes, HIDDEN)).toBeNull();
  });
});

describe("camp objects", () => {
  it("builds a card for each camp object a profession makes, with how to learn it", async () => {
    const data = await realLoad("tailoring");
    const camp = campRecipes(data.file.recipes);
    await open(`${PAGE}?p=tailoring`);
    const section = await screen.findByTestId(PROFESSIONS_TEST_IDS.camp, HIDDEN);
    const cards = within(section).getAllByTestId(PROFESSIONS_TEST_IDS.campObject, HIDDEN);
    expect(cards).toHaveLength(camp.length);
    expect(within(cards[0]!).getByText(camp[0]!.name, HIDDEN)).toBeTruthy();
    expect(within(cards[0]!).getByText(CAMP_OBJECTS_TEXT.skill(camp[0]!.yellow), HIDDEN)).toBeTruthy();
    expect(within(cards[0]!).getByText(CAMP_OBJECTS_TEXT.learnLabel, HIDDEN)).toBeTruthy();
    expect(within(cards[0]!).getByText(CAMP_OBJECTS_TEXT.materialsLabel, HIDDEN)).toBeTruthy();
  });

  it("says where a Blueprint drops, or that it is not known", async () => {
    const data = await realLoad("tailoring");
    const camp = campRecipes(data.file.recipes);
    await open(`${PAGE}?p=tailoring`);
    const cards = within(await screen.findByTestId(PROFESSIONS_TEST_IDS.camp, HIDDEN)).getAllByTestId(PROFESSIONS_TEST_IDS.campObject, HIDDEN);
    camp.forEach((recipe, index) => {
      if (recipe.learn.source !== "item") {
        expect(within(cards[index]!).getByText(CAMP_OBJECTS_TEXT.trainer("Tailoring"), { ...HIDDEN, exact: false })).toBeTruthy();
        return;
      }
      expect(within(cards[index]!).getByText(CAMP_OBJECTS_TEXT.blueprint(recipe.learn.item, recipe.learn.skill), HIDDEN)).toBeTruthy();
      const drop = CAMP_BLUEPRINT_DROPS[recipe.learn.itemId];
      const where = drop ? CAMP_OBJECTS_TEXT.dropsFrom(drop.boss, drop.place) : CAMP_OBJECTS_TEXT.dropUnknown;
      expect(within(cards[index]!).getByText(where, { ...HIDDEN, exact: false })).toBeTruthy();
    });
  });
});

describe("the specialization fork", () => {
  it("shows the choice between the rows it falls between, with the Classic quest to take", async () => {
    const specs = CRAFTING_SPECS.blacksmithing!;
    const data = await realLoad("blacksmithing");
    await open(`${PAGE}?p=blacksmithing`);
    const row = await screen.findByTestId(PROFESSIONS_TEST_IDS.specDecision, HIDDEN);
    expect(within(row).getByText(SPEC_ROW_TEXT.heading(specs.forkAt), { ...HIDDEN, exact: false })).toBeTruthy();
    expect(within(row).getByText(specs.unlearnWarning, HIDDEN)).toBeTruthy();
    for (const choice of specs.choices) {
      const card = within(row).getByTestId(`${PROFESSIONS_TEST_IDS.specChoice}-${choice.id}`, HIDDEN);
      expect(within(card).getByText(choice.summary, HIDDEN)).toBeTruthy();
      const record = data.file.specs?.find((r) => r.spell === choice.spell);
      const quests = specQuestsFor(record, data.sources, FACTION.alliance);
      if (choice.howTo.kind === "quests") {
        expect(quests.length).toBeGreaterThan(0);
        expect(within(card).getAllByText(/^Classic quest /, HIDDEN)).toHaveLength(quests.length);
        quests.forEach((q) => expect(within(card).getByText(specQuestText(q, FACTION.alliance), HIDDEN)).toBeTruthy());
        quests.forEach((q) => expect(within(card).getByText(`${SPEC_ROW_TEXT.handIn} ${itemCountsText(q.items)}.`, HIDDEN)).toBeTruthy());
      } else {
        expect(within(card).queryByText(/^Classic quest /, HIDDEN)).toBeNull();
        expect(within(card).getByText(choice.howTo.text, HIDDEN)).toBeTruthy();
      }
    }
  });

  it("marks the specialization you chose", async () => {
    const specs = CRAFTING_SPECS.blacksmithing!;
    await open(`${PAGE}?p=blacksmithing`);
    const row = await screen.findByTestId(PROFESSIONS_TEST_IDS.specDecision, HIDDEN);
    expect(within(row).queryByText(SPEC_ROW_TEXT.yourChoice, HIDDEN)).toBeNull();
    const choice = specs.choices[0]!;
    await fireEvent.press(screen.getByRole(SEGMENT_ROLE.radio, { name: `Your Blacksmithing specialization: ${choice.label}` }));
    const chosen = within(await screen.findByTestId(PROFESSIONS_TEST_IDS.specDecision, HIDDEN)).getByTestId(`${PROFESSIONS_TEST_IDS.specChoice}-${choice.id}`, HIDDEN);
    expect(within(chosen).getByText(SPEC_ROW_TEXT.yourChoice, HIDDEN)).toBeTruthy();
  });

  it("is not on a profession without specializations", async () => {
    await open(`${PAGE}?p=tailoring`);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.vendors, HIDDEN);
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.specDecision, HIDDEN)).toBeNull();
  });
});
