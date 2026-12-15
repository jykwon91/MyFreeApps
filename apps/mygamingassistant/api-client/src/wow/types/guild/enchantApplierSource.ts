import type { EnchantApplierStanding } from "./enchantApplierStanding";

/** The NPCs that hand out an armor enchant. */
export interface EnchantApplierSource {
  type: "quest" | "vendor";
  npcs: string[];
  area: string;
  standing: EnchantApplierStanding | null;
}
