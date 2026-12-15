import { enchantValue } from "./enchantValue";
import type { StatWeights } from "../../data/weights/statWeights";
import type { EnchantApplier } from "../../types/guild/enchantApplier";

/** What it's worth to a wearer, scored like an Enchanting enchant. 0 = nothing they'd use. */
export function applierValue(applier: EnchantApplier, weights: StatWeights): number {
  return enchantValue({ stats: applier.stats, armor: applier.armor, weaponDamage: 0 }, weights, null);
}
