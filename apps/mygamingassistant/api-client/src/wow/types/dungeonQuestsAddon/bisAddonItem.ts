import type { BisSlotId } from "../../data/bisLists/bisSlots";
import type { ItemPlace } from "../builds/itemPlace";
import type { PlayerFaction } from "../worldMap";

/** One row of a list as the addon gets it: the item and, for each faction, the item page's way to get it. */
export interface BisAddonItem {
  slot: BisSlotId;
  id: number;
  name: string;
  places: Readonly<Record<PlayerFaction, ItemPlace>>;
}
