import type { ItemPlace } from "./itemPlace";
import type { ClientItem } from "../clientItem";

/** One ranked item with where to get it and what you need first ("Revered with Argent Dawn"). */
export interface PlacedChoice {
  item: ClientItem;
  where: ItemPlace;
  needs: readonly string[];
}
