import type { EmptyEnchantReason } from "../../types/guild/emptyEnchantSlot";
import type { EnchantApplier } from "../../types/guild/enchantApplier";

/** A client fit -> the worn Blizzard slot and the card's slot label (the Enchanting cards' words where they overlap). */
export const APPLIER_SLOTS: Readonly<Record<string, { blizzardSlot: string; label: string }>> = {
  Head: { blizzardSlot: "HEAD", label: "Head" },
  Shoulder: { blizzardSlot: "SHOULDER", label: "Shoulder" },
  Chest: { blizzardSlot: "CHEST", label: "Chest" },
  Hands: { blizzardSlot: "HANDS", label: "Gloves" },
  Legs: { blizzardSlot: "LEGS", label: "Legs" },
  Feet: { blizzardSlot: "FEET", label: "Boots" },
};

/**
 * The worn slots that can take a permanent enchant. Ranged is left out: scopes and other weapon additions
 * aren't covered yet, so nothing is said about it. A held-in-off-hand item takes none.
 */
export const ENCHANTABLE_SLOTS: readonly string[] = [
  "HEAD", "NECK", "SHOULDER", "BACK", "CHEST", "WRIST", "HANDS", "LEGS", "FEET", "MAIN_HAND", "OFF_HAND",
];
export const UNENCHANTABLE_INVENTORY_TYPES: readonly string[] = ["HOLDABLE"];

export const ENCHANT_APPLIER_TEXT = {
  /** The NPCs a kit is bought from or a quest is given by, as one phrase. */
  npcs: (names: readonly string[]) => names.join(" or "),
  unconfirmed: "Availability in Forever not confirmed",
  nobodyMakesKit: "Nobody in the guild makes this - buy the kit or find a crafter",
  questFrom: "Quest from",
  soldBy: "Sold by",
  cost: (amount: string, type: "quest" | "vendor") => (type === "vendor" ? `Price: ${amount}` : `The quest also charges ${amount}`),
  standing: (rank: string, faction: string) => `needs ${rank} with ${faction}`,
  notSimulated: "Also fits, not simulated",
  emptyHeading: "Unenchanted slots with no suggestion",
} as const;

export const EMPTY_ENCHANT_TEXT: Readonly<Record<EmptyEnchantReason, string>> = {
  none: "No enchant exists for this slot",
  noneAtLevel: "No enchant exists for this slot at their level",
  noBenefit: "None this member benefits from",
  nobodyMakes: "Nobody in the guild makes one that helps",
};

/** A kit needs a crafter; quest and vendor enchants don't. */
export function isKit(applier: EnchantApplier): boolean {
  return applier.craft !== null;
}
