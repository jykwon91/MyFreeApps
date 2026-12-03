import type { ItemPlace } from "@/games/wow-forever/types/builds/itemPlace";
import type { ClientItem } from "@/games/wow-forever/types/clientItem";

/** One ranked item with where to get it and what you need first ("Revered with Argent Dawn"). */
export interface PlacedChoice {
  item: ClientItem;
  where: ItemPlace;
  needs: readonly string[];
}
