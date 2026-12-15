import type { GuildMatchBeneficiary } from "./guildMatch";

/**
 * Why a worn, unenchanted slot has no card: nothing enchants it (or nothing at their level), nothing that
 * does is worth anything to them, or what would be is an Enchanting recipe nobody in the guild knows.
 */
export type EmptyEnchantReason = "none" | "noneAtLevel" | "noBenefit" | "nobodyMakes";

export interface EmptyEnchantSlot {
  beneficiary: GuildMatchBeneficiary;
  blizzardSlot: string;
  reason: EmptyEnchantReason;
}
