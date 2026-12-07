import { describe, expect, it, vi } from "vitest";
import recipeItems from "../wow/data/professions/crafting/recipeItems.json";
import { loadCraftingRecipeFile } from "../wow/crafting/loadCraftingData";
import { CRAFTING_PROFESSION, type CraftingProfession } from "../wow/types/crafting";
import { buildRecipeItemIndex } from "../wow/lib/itemPages/recipeItemIndex";

describe("the recipe item map", () => {
  it("names, for every item a crafting file teaches a recipe from, the profession the item index gives it", async () => {
    const professions = Object.values(CRAFTING_PROFESSION) as CraftingProfession[];
    const files = await Promise.all(professions.map(loadCraftingRecipeFile));
    const index = buildRecipeItemIndex(new Map(professions.map((p, i) => [p, files[i]])));
    const expected = Object.fromEntries([...index].map(([id, item]) => [String(id), item.profession]));
    expect(recipeItems.professions).toEqual(expected);
  });
});

describe("a recipe item's tooltip", () => {
  it("reads one crafting file, not all seven", async () => {
    vi.resetModules();
    const read = vi.fn();
    vi.doMock("../wow/crafting/loadCraftingData", () => ({
      loadCraftingRecipeFile: async (profession: string) => {
        read(profession);
        return (await import(`../wow/data/professions/crafting/${profession}.json`)).default;
      },
    }));
    const { loadItemTooltip, cachedRecipeItemTooltip } = await import("../wow/lib/itemPages/itemTooltipLoader");
    const [itemId, profession] = Object.entries(recipeItems.professions).find(([id]) => Number(id) > 0)!;
    await loadItemTooltip(Number(itemId)).catch(() => null);
    expect(cachedRecipeItemTooltip(Number(itemId))?.recipe.profession).toBe(profession);
    expect(read.mock.calls).toEqual([[profession]]);
    vi.doUnmock("../wow/crafting/loadCraftingData");
  });
});
