import type { PreBisEnchant } from "./preBisEnchant";

export interface PreBisEnchantSlot {
  slot: string;
  best: PreBisEnchant;
  /** A trainer-taught one when the best needs a formula, else the next best; null when there's only one. */
  cheaper: PreBisEnchant | null;
  /** The name of a stronger enchant whose formula only comes from raids; null when there is none. */
  raidOnlyName: string | null;
}
