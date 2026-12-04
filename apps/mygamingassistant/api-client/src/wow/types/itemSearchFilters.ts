import type { WowClassId } from "../data/classes";
import type { ItemSlot } from "../data/itemSlots";
import type { WeightBracket } from "../data/weights/statWeights";
import type { ClientItem } from "./clientItem";

/** What the item search narrows and orders by, besides the typed name. */
export interface ItemSearchFilters {
  slot: ItemSlot | null;
  /** Hide items restricted to other classes; null = show every class's items. */
  usableBy: WowClassId | null;
  /** Breaks ties: leveling favours items you can wear before 60, level60 the rest. */
  bracket: WeightBracket;
  /** Only items this accepts (e.g. "fits a Warlock's Head slot"); applied before the class check, never counted as hidden. */
  fits?: (item: ClientItem) => boolean;
}
