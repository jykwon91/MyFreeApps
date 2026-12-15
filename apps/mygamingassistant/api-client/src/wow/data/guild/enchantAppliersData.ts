import data from "./enchantAppliers.json";
import type { EnchantApplier } from "../../types/guild/enchantApplier";

/** Armor kits and quest / vendor enchants (generated: `scripts.wow_enchant_appliers.build`). */
export const ENCHANT_APPLIERS = data.appliers as unknown as readonly EnchantApplier[];
