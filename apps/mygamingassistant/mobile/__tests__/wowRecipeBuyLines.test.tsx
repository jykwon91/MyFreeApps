import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { RECIPE_VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { loadZoneById } from "@mygamingassistant/api-client/wow/gathering/loadZoneById";
import { craftVendorRecipes } from "@mygamingassistant/api-client/wow/lib/recipeVendors/collectVendorRecipes";
import { groupRecipeVendors } from "@mygamingassistant/api-client/wow/lib/recipeVendors/groupRecipeVendors";
import { nearestBuys } from "@mygamingassistant/api-client/wow/lib/recipeVendors/nearestBuys";
import { buyLineDetail, otherFactionName } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import { playerPoint } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorDistance";
import type { ItemSources, VendorSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { RecipeBuy } from "@mygamingassistant/api-client/wow/types/recipeVendors/recipeBuy";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { render, screen, within } from "@testing-library/react-native";
import { PROFESSIONS_TEST_IDS } from "../src/constants/wowProfessions";
import RecipeBuyLines from "../src/features/wow/professions/RecipeBuyLines";

jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useNavigation: () => ({ getState: () => ({ index: 0, routes: [{ name: "x" }] }) }),
}));

const HIDDEN = { includeHiddenElements: true };

const sourcesFor = (vendors: VendorSpot[]): ItemSources => ({
  vendors,
  price: 120,
  quests: [],
  drop: null,
  skinning: null,
  disenchant: null,
  fishing: [],
  containers: [],
  objectSpots: [],
  containerDrops: [],
});

/** Real vendors from the Tailoring data: two the Alliance can use in different spots, and one only the Horde can. */
async function realVendors() {
  const data = await loadCraftingData("tailoring");
  const unlocated: VendorPlace = { faction: FACTION.alliance, here: null, zoneById: new Map() };
  const { yours, other } = groupRecipeVendors(craftVendorRecipes(data.file.recipes, data.sources), unlocated);
  const first = yours[0]!.vendor;
  const second = yours.find((group) => group.vendor.zoneId !== first.zoneId)!.vendor;
  return { first, second, theirs: other[0]!.vendor };
}

async function placeAt(vendor: VendorSpot, faction: VendorPlace["faction"]): Promise<VendorPlace> {
  const zoneById = await loadZoneById();
  return { faction, here: playerPoint(zoneById, vendor.zoneId, { x: vendor.x, y: vendor.y }), zoneById };
}

describe("RecipeBuyLines", () => {
  it("marks the nearest vendor and shows how far each is, once you are located and there are several to buy", async () => {
    const { first, second } = await realVendors();
    const place = await placeAt(second, FACTION.alliance);
    const buys: RecipeBuy[] = [
      { itemId: 1, name: "Pattern: Far", sources: sourcesFor([first]) },
      { itemId: 2, name: "Pattern: Near", sources: sourcesFor([second]) },
    ];
    const lines = nearestBuys(buys, place);
    await render(<RecipeBuyLines buys={buys} place={place} />);
    const shown = screen.getAllByTestId(PROFESSIONS_TEST_IDS.buyLine, HIDDEN);
    expect(shown).toHaveLength(2);
    expect(screen.getAllByText(RECIPE_VENDOR_TEXT.nearest, HIDDEN)).toHaveLength(1);
    expect(within(shown[0]!).getByText(RECIPE_VENDOR_TEXT.nearest, HIDDEN)).toBeTruthy();
    expect(within(shown[0]!).getByText("Pattern: Near", HIDDEN)).toBeTruthy();
    lines.forEach((line, index) => {
      if (line.kind !== "vendor") throw new Error("expected a vendor line");
      expect(within(shown[index]!).getByText(buyLineDetail(line.near.vendor, line.buy.sources.price, line.near.yards), HIDDEN)).toBeTruthy();
    });
  });

  it("does not mark a nearest vendor when you have not said where you are", async () => {
    const { first, second } = await realVendors();
    const place: VendorPlace = { faction: FACTION.alliance, here: null, zoneById: new Map() };
    const buys: RecipeBuy[] = [
      { itemId: 1, name: "Pattern: A", sources: sourcesFor([first]) },
      { itemId: 2, name: "Pattern: B", sources: sourcesFor([second]) },
    ];
    await render(<RecipeBuyLines buys={buys} place={place} />);
    expect(screen.getAllByTestId(PROFESSIONS_TEST_IDS.buyLine, HIDDEN)).toHaveLength(2);
    expect(screen.queryByText(RECIPE_VENDOR_TEXT.nearest, HIDDEN)).toBeNull();
  });

  it("does not mark a nearest vendor when there is only one recipe to buy", async () => {
    const { first } = await realVendors();
    const place = await placeAt(first, FACTION.alliance);
    await render(<RecipeBuyLines buys={[{ itemId: 1, name: "Pattern: A", sources: sourcesFor([first]) }]} place={place} />);
    expect(screen.getAllByTestId(PROFESSIONS_TEST_IDS.buyLine, HIDDEN)).toHaveLength(1);
    expect(screen.queryByText(RECIPE_VENDOR_TEXT.nearest, HIDDEN)).toBeNull();
  });

  it("says so when only the other faction's vendors sell the recipe", async () => {
    const { theirs } = await realVendors();
    const place: VendorPlace = { faction: FACTION.alliance, here: null, zoneById: new Map() };
    await render(<RecipeBuyLines buys={[{ itemId: 1, name: "Pattern: Theirs", sources: sourcesFor([theirs]) }]} place={place} />);
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.buyLine, HIDDEN)).toBeNull();
    expect(screen.getByText(RECIPE_VENDOR_TEXT.onlyOtherSells(otherFactionName(FACTION.alliance)), HIDDEN)).toBeTruthy();
    expect(screen.getByText("Pattern: Theirs.", HIDDEN)).toBeTruthy();
  });
});
