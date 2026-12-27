import type { SourceLookup } from "../data/sourceDecode";
import type { CraftingFile } from "./crafting";
import type { VendorPlace } from "./recipeVendors/vendorPlace";
import type { PlayerFaction } from "./worldMap";

/** Where the player is, and what the guide knows about where things come from. */
export interface CraftPlace {
  sources: SourceLookup;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The player's level, to rank the mobs they can farm first. Null = not set. */
  level: number | null;
  /** Which profession makes a material, and the recipes to make this profession's own (bolts). */
  file: Pick<CraftingFile, "madeBy" | "recipes" | "smelting" | "specs">;
  /** Where the player stands, to name the nearest recipe vendor. */
  vendors: VendorPlace;
}
