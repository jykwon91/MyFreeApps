import type { BisSlotId } from "../../data/bisLists/bisSlots";
import type { BisListItems } from "./bisListItems";

/** A list's rows after a pick, and the other rows the pick emptied. */
export interface PlacedBisItem {
  items: BisListItems;
  cleared: readonly BisSlotId[];
}
