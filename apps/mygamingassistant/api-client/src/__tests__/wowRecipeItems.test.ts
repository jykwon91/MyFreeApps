import { describe, expect, it, vi } from "vitest";
import recipeItemFile from "../wow/data/professions/crafting/recipeItems.json";
import { loadCraftingRecipeFile } from "../wow/crafting/loadCraftingData";
import { CRAFTING_PROFESSION, type CraftingProfession } from "../wow/types/crafting";
import { decodeRecipeItem } from "../wow/lib/itemPages/decodeRecipeItem";
import type { RecipeItemFile } from "../wow/types/itemPages/recipeItemFile";
import { oldRecipeItemIndex } from "./support/oldRecipeItemIndex";

const file = recipeItemFile as unknown as RecipeItemFile;

describe("the recipe item file", () => {
  it("decodes, for every item a crafting file teaches a recipe from, exactly what the crafting files gave the tooltip", async () => {
    const professions = Object.values(CRAFTING_PROFESSION) as CraftingProfession[];
    const files = await Promise.all(professions.map(loadCraftingRecipeFile));
    const old = oldRecipeItemIndex(new Map(professions.map((p, i) => [p, files[i]])));
    expect(Object.keys(file.items)).toHaveLength(old.size);
    for (const [itemId, expected] of old) expect(decodeRecipeItem(itemId, file)).toEqual(expected);
  });

  it("knows no recipe for an item that teaches none", () => {
    expect(decodeRecipeItem(999_999_9, file)).toBeNull();
  });
});

describe("a recipe item's tooltip", () => {
  it("reads no crafting file", async () => {
    vi.resetModules();
    const read = vi.fn();
    vi.doMock("../wow/crafting/loadCraftingData", () => ({ loadCraftingRecipeFile: read }));
    const { loadItemTooltip, cachedRecipeItemTooltip } = await import("../wow/lib/itemPages/itemTooltipLoader");
    const [itemId, row] = Object.entries(file.items).find(([id]) => Number(id) > 0)!;
    await loadItemTooltip(Number(itemId)).catch(() => null);
    expect(cachedRecipeItemTooltip(Number(itemId))?.recipe.profession).toBe(row[1]);
    expect(read).not.toHaveBeenCalled();
    vi.doUnmock("../wow/crafting/loadCraftingData");
  });
});
