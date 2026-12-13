import type { StatKey } from "../../data/statKeys";
import type { ENCHANT_SLOTS } from "../../data/preBis/preBisEnchants";

export interface PreBisEnchantPick {
  slot: (typeof ENCHANT_SLOTS)[number];
  /** The enchant's spell in the Forever client. */
  spell: number;
  stats: Partial<Record<StatKey, number>>;
}
