import type { ItemQuality, ItemSlot } from "../../data/itemSlots";
import type { ItemChangeMark } from "./itemChangeMark";
import type { ItemClassGroup } from "./itemClassGroup";

/** What the item browser narrows the list by. Empty lists and nulls mean "no filter". */
export interface ItemBrowserFilters {
  query: string;
  qualities: readonly ItemQuality[];
  groups: readonly ItemClassGroup[];
  slots: readonly ItemSlot[];
  types: readonly string[];
  changes: readonly ItemChangeMark[];
  requiredMin: number | null;
  requiredMax: number | null;
  itemLevelMin: number | null;
  itemLevelMax: number | null;
}
