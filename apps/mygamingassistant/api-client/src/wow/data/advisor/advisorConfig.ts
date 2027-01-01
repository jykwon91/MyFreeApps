/** The Advisor page's thresholds. */
import valuableSpells from "./valuableSpells.json";

/** `itemEffects.json` notes for flat Equip stats, which the score does count (`scripts.wow_gear.build`). */
export const COUNTED_EFFECT_PREFIXES: readonly string[] = ["equip: +", "equip: -"];
/** `itemEffects.json` lines that aren't an effect of their own: no combat value, or the estimate beside an unvalued one. */
export const VALUELESS_EFFECT_STATS: ReadonlySet<string> = new Set(["none", "budget"]);

/** Idle materials worth less than this in total aren't worth a flag (copper). */
export const IDLE_MATERIALS_MIN_COPPER = 10_000;
export const IDLE_MATERIALS_LISTED = 8;

/** A skill this close to its cap needs the next rank trained. */
export const SKILL_CAP_MARGIN = 15;
export const SKILL_CAP = 300;
/** At the level cap, a skill under this is far behind. */
export const SKILL_LOW = { primary: 225, secondary: 150 } as const;
/** Cooking, First Aid and Fishing, by the client's SkillLine id. */
export const SECONDARY_SKILLS: Readonly<Record<number, string>> = { 185: "Cooking", 129: "First Aid", 356: "Fishing" };

/** A next standing is "close" when this share of the current one is left, or less. */
export const REPUTATION_CLOSE_SHARE = 0.35;

/** Bags saved longer ago than this may no longer be what you carry. */
export const BAGS_STALE_HOURS = 24;

/** Quest suggestions shown for one gear slot: pre-raid rewards first, then the biggest gains. */
export const QUEST_FLAGS_PER_SLOT = 3;
/** Classic quests that need a raid but that Blizzard's API doesn't mark as raid ones (Classic knowledge). */
export const RAID_GATED_QUESTS: ReadonlySet<string> = new Set([
  "C'Thun's Legacy",
  "The Lord of Blackrock",
  "The Path of the Invoker",
  "The Changing of Paths - Protector No More",
  "Azuregos's Magical Ledger",
]);
/** Raid quests named in their one shared flag. */
export const RAID_QUESTS_LISTED = 30;
/** Cards a group opens with; the rest are behind "Show more". */
export const FLAGS_SHOWN = 5;

/** Missing recipes flagged one by one per profession (pre-raid ones are all flagged), and how many of the rest are named. */
export const RECIPE_FLAGS_PER_PROFESSION = 6;
export const RECIPES_LISTED = 30;

/** Ways to earn standing named per kind on a card. */
export const EARN_NAMED = 2;

/** Raw reputation points at which each standing starts, Hated (0) to Exalted (7): the game's bands. */
export const REPUTATION_TIER_BASE: readonly number[] = [-42_000, -6_000, -3_000, 0, 3_000, 9_000, 21_000, 42_000];

/** The Recipes page's id for Enchanting. */
export const RECIPE_PROFESSIONS_ENCHANTING = "enchanting" as const;

/** The mount spell each of those quests teaches, for its icon (`scripts.wow_icons.build` reads it too). */
export const VALUABLE_SPELLS: Readonly<Record<number, number>> = valuableSpells;

/** Class quests that reward something big, by class. */
export const VALUABLE_QUESTS: Readonly<Record<string, readonly { questId: number; reward: string }[]>> = {
  warlock: [{ questId: 7631, reward: "the Dreadsteed, your epic mount" }],
  paladin: [{ questId: 7647, reward: "the Charger, your epic mount" }],
};

/**
 * A SavedVariables file bigger than this isn't read (bytes): a bigger one is a mistake or a hostile file. It is far above the
 * World Map capture reader's 5 MB (MAX_SAVED_VARIABLES_BYTES), which reads one small addon; Syndicator keeps every character's
 * bags, bank and mail.
 */
export const ADVISOR_FILE_MAX_BYTES = 25 * 1024 * 1024;
/** The only kind of file the game writes its saved variables to. */
export const ADVISOR_FILE_EXTENSION = ".lua";
/** Syndicator.lua and MGAProfessions.lua: a pick of more files than this isn't what the page asks for. */
export const ADVISOR_FILES_AT_ONCE = 2;
