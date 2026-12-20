import { recipeRowLabel } from "../src/utils/recipeRowLabel";
import type { RecipeMatch } from "@mygamingassistant/api-client/wow/types/recipes/recipeMatch";
import { recipeCostLines } from "../src/utils/recipeCostLines";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";

const ENTRY = {
  name: "Linen Bandage",
  profession: "firstaid",
  skill: 1,
  learn: { kind: "start" },
  recipeSources: null,
  sourceUnknown: false,
  makes: { id: 1251, name: "Linen Bandage", count: 1, quality: "common" },
  reagents: [{ id: 2589, name: "Linen Cloth", count: 1 }, { id: 2996, name: "Bolt of Linen Cloth", count: 2 }],
} as unknown as RecipeEntry;

describe("recipeRowLabel", () => {
  it("says everything the lines under a closed row show", () => {
    expect(recipeRowLabel({ entry: ENTRY, viaReagent: null })).toBe("Linen Bandage, First Aid 1, Known from the start, Materials: 1 Linen Cloth, 2 Bolt of Linen Cloth");
  });

  it("names the ingredient that matched, and leaves out materials when there are none", () => {
    const match: RecipeMatch = { entry: { ...ENTRY, reagents: [] }, viaReagent: "Linen Cloth" };
    expect(recipeRowLabel(match)).toBe("Linen Bandage, First Aid 1, Known from the start, Uses Linen Cloth");
  });
});

const prices = (rows: Record<number, number>) => ({ byId: new Map(Object.entries(rows).map(([id, marketValue]) => [Number(id), { marketValue }])) }) as unknown as AuctionPrices;

describe("recipeCostLines", () => {
  it("sums the materials and says which way is cheaper", () => {
    const lines = recipeCostLines(ENTRY, prices({ 2589: 100, 2996: 200, 1251: 1000 }));
    expect(lines).toMatchObject({ notCounted: null, buy: "~10s" });
    expect(lines.materials).toBe("~5s");
    expect(lines.verdict).toMatch(/^Cheaper to craft/);
  });

  it("calls the sum 'at least' and names what is left out when a material has no price", () => {
    const lines = recipeCostLines(ENTRY, prices({ 2589: 100 }));
    expect(lines.materials).toMatch(/^at least /);
    expect(lines.notCounted).toBe("Not the full cost. Not counted, no auction price: Bolt of Linen Cloth");
    expect(lines.verdict).toBeNull();
  });

  it("still offers buying one, and says 'no auction price' for the materials, when no material has a price", () => {
    expect(recipeCostLines(ENTRY, prices({ 1251: 1000 }))).toEqual({ materials: "no auction price", notCounted: null, buy: "~10s", verdict: null });
  });

  it("says 'no auction price' for the item too when nothing has one, and lists no materials for a recipe without any", () => {
    expect(recipeCostLines(ENTRY, prices({})).buy).toBe("no auction price");
    expect(recipeCostLines({ ...ENTRY, reagents: [] }, prices({}))).toEqual({ materials: null, notCounted: null, buy: "no auction price", verdict: null });
  });

  it("has no buy line for a recipe that makes nothing", () => {
    expect(recipeCostLines({ ...ENTRY, makes: null }, prices({ 2589: 100, 2996: 200 })).buy).toBeNull();
  });
});
