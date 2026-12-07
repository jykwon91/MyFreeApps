import { loadCraftingRecipeFile } from "../../crafting/loadCraftingData";
import { FOREVER_ITEM_SHARDS } from "../../data/itemPages/itemPageShards";
import { decodeClientItems } from "../decodeClientItems";
import { decodeItemFacts } from "./decodeItemFacts";
import { itemPageShard, shardLoader } from "./itemPageShard";
import { loadOtherItem } from "./loadOtherItem";
import { loadRecipeItemProfession } from "./loadRecipeItemProfession";
import { buildRecipeItemIndex } from "./recipeItemIndex";
import type { CraftingProfession } from "../../types/crafting";
import type { ItemTooltipData } from "../../types/itemPages/itemTooltipData";
import type { OtherItem } from "../../types/itemPages/otherItem";
import type { RecipeItem } from "../../types/itemPages/recipeItem";
import type { RecipeItemTooltipData } from "../../types/itemPages/recipeItemTooltipData";

// A tooltip loads only its item's Forever shard (the item page's lighter
// half), never the full item list. A loaded shard fills the cache for every
// item in it, so later hovers on that shard are instant.
const loaded = new Map<number, ItemTooltipData | null>();
const pendingShards = new Map<number, Promise<void>>();
const loadedShards = new Set<number>();
// An item the Forever files lack may still be a recipe item (Pattern, Plans...) the profession data knows.
const recipeTooltips = new Map<number, RecipeItemTooltipData | null>();
// Neither gear nor a known recipe: a reward item may still have its own text (consumables, signposts...).
const otherTooltips = new Map<number, OtherItem | null>();
// One profession's recipe items, once its file is read (a failed read is forgotten so the next hover tries again).
const professionIndexes = new Map<CraftingProfession, Promise<ReadonlyMap<number, RecipeItem>>>();

async function loadShard(itemId: number): Promise<void> {
  const forever = shardLoader(FOREVER_ITEM_SHARDS, itemId);
  if (!forever) throw new Error(`Item data for ${itemId} is missing from the build`);
  const [file, suffix] = await Promise.all([forever(), import("../../data/items/classic/randomSuffixItems.json")]);
  for (const item of decodeClientItems(file, suffix.default.ids).items) {
    loaded.set(item.id, { item, facts: decodeItemFacts(file.facts[String(item.id)]) });
  }
  loadedShards.add(itemPageShard(itemId));
}

/** A tooltip's data if it's loaded: undefined = not yet, null = not in the Forever files. */
export function cachedItemTooltip(itemId: number): ItemTooltipData | null | undefined {
  return loaded.get(itemId);
}

/** For an item that isn't in the Forever files: its recipe tooltip, or null when it teaches no recipe. */
export function cachedRecipeItemTooltip(itemId: number): RecipeItemTooltipData | null {
  return recipeTooltips.get(itemId) ?? null;
}

/** For an item that is neither gear nor a known recipe: its own tooltip, or null. */
export function cachedOtherItemTooltip(itemId: number): OtherItem | null {
  return otherTooltips.get(itemId) ?? null;
}

async function loadForeverItem(itemId: number): Promise<ItemTooltipData | null> {
  const cached = loaded.get(itemId);
  if (cached !== undefined) return cached;
  const shard = itemPageShard(itemId);
  if (!loadedShards.has(shard)) {
    let pending = pendingShards.get(shard);
    if (!pending) {
      pending = loadShard(itemId).finally(() => pendingShards.delete(shard));
      pendingShards.set(shard, pending);
    }
    await pending;
  }
  return loaded.get(itemId) ?? null;
}

function professionIndex(profession: CraftingProfession): Promise<ReadonlyMap<number, RecipeItem>> {
  let index = professionIndexes.get(profession);
  if (!index) {
    index = loadCraftingRecipeFile(profession).then((file) => buildRecipeItemIndex(new Map([[profession, file]])));
    professionIndexes.set(profession, index);
    index.catch(() => professionIndexes.delete(profession));
  }
  return index;
}

async function loadRecipeItem(itemId: number): Promise<RecipeItemTooltipData | null> {
  const profession = await loadRecipeItemProfession(itemId);
  if (!profession) return null;
  const recipe = (await professionIndex(profession)).get(itemId);
  if (!recipe) return null;
  return { recipe, product: recipe.creates ? await loadForeverItem(recipe.creates.id) : null };
}

/**
 * Loads the item's shard once; an item the Forever files lack also loads the profession data, to see
 * whether it teaches a recipe (the generated item -> profession map names the one file to read), and failing that the other reward items. A failed load is forgotten so the next hover tries again.
 */
export async function loadItemTooltip(itemId: number): Promise<ItemTooltipData | null> {
  const cached = loaded.get(itemId);
  if (cached !== undefined) return cached;
  const data = await loadForeverItem(itemId);
  if (!data) {
    const recipe = await loadRecipeItem(itemId);
    recipeTooltips.set(itemId, recipe);
    if (!recipe) otherTooltips.set(itemId, (await loadOtherItem(itemId))?.item ?? null);
  }
  loaded.set(itemId, data);
  return data;
}
