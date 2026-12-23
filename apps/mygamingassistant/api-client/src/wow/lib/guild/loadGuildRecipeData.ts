import { loadRecipeSpells } from "../character/loadRecipeSpells";
import { loadRecipeBook } from "../recipes/loadRecipeBook";
import { recipeEntryLookup } from "../recipes/recipeEntryLookup";
import type { RecipeEntry } from "../../types/recipes/recipeEntry";
import type { GuildRecipeData } from "../../types/guild/guildRecipeData";

interface Built {
  entries: readonly RecipeEntry[];
  spells: GuildRecipeData["spells"];
  data: GuildRecipeData;
}

let built: Built | null = null;

/**
 * What the guild's recipe results need to show icons and links: the recipe book as a lookup, and the Blizzard-id to spell map.
 * Both files load once (a failed load is asked for again next time); the lookup over them is built once too, so every search gets
 * the same object and the list is not redrawn for nothing.
 */
export async function loadGuildRecipeData(): Promise<GuildRecipeData> {
  const [entries, spells] = await Promise.all([loadRecipeBook(), loadRecipeSpells()]);
  if (built?.entries !== entries || built.spells !== spells) built = { entries, spells, data: { lookup: recipeEntryLookup(entries), spells } };
  return built.data;
}
