import type { ItemBind } from "../itemPages/itemBind";
import type { RankedGearItem } from "../rankedGearItem";
import type { PreBisWay } from "./preBisWay";

/** A ranked item with every known way to get it. */
export interface PreBisChoice {
  ranked: RankedGearItem;
  /** Most practical first; empty = no known way. */
  ways: readonly PreBisWay[];
  bind: ItemBind | null;
}
