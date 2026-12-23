import type { StatKey } from "../statKeys";
import { PROFESSION_SKILL_LINES } from "../professions/professionSkillLines";
import type { EnchantSlot } from "../../crafting/cheapestRoute";
import type { ClientItem } from "../../types/clientItem";
import type { EnchantSlotTarget } from "../../types/guild/enchantSlotTarget";
import type { GuildHelpMode } from "../../types/guild/guildHelpMode";
import type { GuildMatchType } from "../../types/guild/guildMatch";

/** Enchant scores are sums of fractions, so equal worth can differ in the last bits. */
export const SAME_SCORE_TOLERANCE = 1e-9;

/** The PvE / PvP chips. */
export const HELP_MODES: readonly GuildHelpMode[] = ["pve", "pvp"];
export const HELP_MODE_LABELS: Readonly<Record<GuildHelpMode, string>> = { pve: "PvE", pvp: "PvP" };

/** All filter values for the match-type chip. */
export const HELP_TYPES: readonly (GuildMatchType | "all")[] = ["all", "enchant", "gear"];
export const HELP_TYPE_LABELS: Readonly<Record<GuildMatchType | "all", string>> = {
  all: "All",
  enchant: "Enchants",
  gear: "Gear upgrades",
};

/** The tag on a card's header. */
export const HELP_KIND_LABELS: Readonly<Record<GuildMatchType, string>> = { enchant: "Enchant", gear: "Gear" };

export const GUILD_HELP_PROBLEM = "Couldn't load the guild's gear and recipes.";

/**
 * Score must be this many percent better than worn to count as an upgrade.
 * Matches the item-compare page's SAME_SCORE_PCT (2).
 */
export const UPGRADE_THRESHOLD_PCT = 2;

/**
 * The stats whose single point is a "main stat point": what a gain is told in, since weight sets aren't
 * scaled alike (a healer spec's may top out at 0.4).
 */
export const MAIN_STATS: readonly StatKey[] = ["strength", "agility", "stamina", "intellect", "spirit", "spell_power", "spell_damage", "healing"];

/**
 * An enchant worth less than this many points of the wearer's best main stat is still offered (an empty
 * slot gains something from it), but marked small, and it ranks below the bigger ones: +7 Stamina boots
 * for a Warlock are worth 0.7 Spell damage.
 */
export const SMALL_GAIN_POINTS = 1;

/** No item list (it failed to load): weapon speeds are unknown, so flat weapon damage isn't weighed. */
export const NO_HELP_ITEMS: ReadonlyMap<number, ClientItem> = new Map();

/** The Help each other tab's words. */
export const GUILD_HELP_TEXT = {
  madeByLabel: "Made by",
  modeLabel: "Score gear for",
  /** Under the PvE / PvP chips. WoW Forever hasn't published stat weights, so both modes say where theirs come from. */
  weightsNote: {
    pve: "Upgrades are scored with Classic stat weights. WoW Forever hasn't published its own, so treat these as a guide. A gear upgrade or enchant says what it's worth in the wearer's top stat.",
    pvp: "PvP scores are estimates built on Classic stat weights: they count Stamina as much as your best main stat, since Classic PvP guides rank Stamina first. WoW Forever hasn't published its own. A gear upgrade or enchant says what it's worth in the wearer's top stat.",
  },
  /** The chip that hides everyone below the level cap, so raid prep shows only the characters that will raid. */
  maxLevelOnly: "Level 60 only",
  madeByAnyone: "Anyone",
  /** A member's level next to their name, an item's level after its name, and the reagent list. */
  level: (level: number) => `lv ${level}`,
  itemLevel: (itemLevel: number) => `(ilvl ${itemLevel})`,
  reagentsFor: (recipe: string) => `Reagents for ${recipe}`,
  reagentPrice: (price: string) => `${price} ea`,
  /** A card's two rows. */
  best: "Best",
  secondBest: "2nd best",
  noOtherOption: "No other option",
  sameGain: "Same gain",
  wearing: "Wearing",
  showMaterials: "Show materials",
  hideMaterials: "Hide materials",
  estimatedCost: "Est. cost:",
  freeCost: "free (self-farmed)",
  unknownCost: "unknown",
  forLabel: "Help for",
  forEveryone: "Everyone",
  /** Above the cards when one crafter is picked. */
  madeBySummary: (crafter: string, members: number) =>
    `${members} ${members === 1 ? "member" : "members"} could use something ${crafter} makes. Showing only ${crafter}'s recipes.`,
  madeByNone: (crafter: string) => `Nobody in the guild needs anything ${crafter} can make right now.`,
  noneAtAll: "No opportunities found — everyone is fully enchanted and well-geared!",
  noneForFilter: "No matches for the current filter.",
} as const;

/** On a Help each other card where the member can make it with their own profession. */
export const GUILD_HELP_SELF_MADE = "can make this themselves";

/** Blizzard's SkillLine id for Enchanting (the crafter must have this profession). */
export const ENCHANTING_SKILL_LINE_ID: number = PROFESSION_SKILL_LINES.enchanting;

/**
 * Maps the game's enchant slot name (from "Enchant <Slot> - …") to the
 * Blizzard CharacterItem.slot values it applies to, plus optional
 * inventory_type constraints (shields vs off-hands, 1H vs 2H weapons).
 */
export const ENCHANT_SLOT_TARGETS: Readonly<Record<EnchantSlot, EnchantSlotTarget>> = {
  "Bracer":    { blizzardSlots: ["WRIST"],                 inventoryTypeIs: null,         inventoryTypesNot: [] },
  "Cloak":     { blizzardSlots: ["BACK"],                  inventoryTypeIs: null,         inventoryTypesNot: [] },
  "Chest":     { blizzardSlots: ["CHEST"],                 inventoryTypeIs: null,         inventoryTypesNot: [] },
  "Boots":     { blizzardSlots: ["FEET"],                  inventoryTypeIs: null,         inventoryTypesNot: [] },
  "Gloves":    { blizzardSlots: ["HANDS"],                 inventoryTypeIs: null,         inventoryTypesNot: [] },
  "Shield":    { blizzardSlots: ["OFF_HAND"],              inventoryTypeIs: "SHIELD",     inventoryTypesNot: [] },
  // "Enchant Weapon" is one-handed only: not two-handers, shields or held-in-off-hand items.
  "Weapon":    { blizzardSlots: ["MAIN_HAND", "OFF_HAND"], inventoryTypeIs: null,         inventoryTypesNot: ["SHIELD", "TWOHWEAPON", "HOLDABLE"] },
  "2H Weapon": { blizzardSlots: ["MAIN_HAND"],             inventoryTypeIs: "TWOHWEAPON", inventoryTypesNot: [] },
  "Off-Hand":  { blizzardSlots: ["OFF_HAND"],              inventoryTypeIs: null,         inventoryTypesNot: ["SHIELD", "HOLDABLE"] },
  "Necklace":  { blizzardSlots: ["NECK"],                  inventoryTypeIs: null,         inventoryTypesNot: [] },
};
