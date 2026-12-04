/** The reputation rewards page's fixed values: URL params, storage key, item classes and texts. */
import type { StatKey } from "../statKeys";
import { REWARD_SHOW, type RewardShow } from "../../types/reputation/rewardShow";
import { CRAFTING_PROFESSION, type CraftingProfession } from "../../types/crafting";

export const REPUTATION_PAGE_PATH = "/wow-forever/reputation";
export const REPUTATION_SHOW_PARAM = "show";
export const REPUTATION_FACTION_PARAM = "faction";

/** Your professions, as picked on this page. Stored — never rename. */
export const REPUTATION_PROFESSIONS_STORAGE_KEY = "mga.wowForever.reputation.professions.v1";
export const DEFAULT_REPUTATION_PROFESSIONS: readonly CraftingProfession[] = [
  CRAFTING_PROFESSION.tailoring,
  CRAFTING_PROFESSION.enchanting,
];

/** The professions whose recipes reputation vendors sell, in the picker's order. */
export const REPUTATION_PROFESSIONS: readonly CraftingProfession[] = [
  CRAFTING_PROFESSION.alchemy,
  CRAFTING_PROFESSION.blacksmithing,
  CRAFTING_PROFESSION.enchanting,
  CRAFTING_PROFESSION.engineering,
  CRAFTING_PROFESSION.firstaid,
  CRAFTING_PROFESSION.leatherworking,
  CRAFTING_PROFESSION.tailoring,
];

export const REPUTATION_PROFESSION_LABEL: Readonly<Record<CraftingProfession, string>> = {
  alchemy: "Alchemy",
  blacksmithing: "Blacksmithing",
  enchanting: "Enchanting",
  engineering: "Engineering",
  firstaid: "First Aid",
  leatherworking: "Leatherworking",
  tailoring: "Tailoring",
};

/** The Forever client's bandages and First Aid formulas ask for this skill line, not First Aid's own 129. */
export const EXTRA_PROFESSION_SKILL_LINES: Readonly<Record<number, CraftingProfession>> = {
  2942: CRAFTING_PROFESSION.firstaid,
};

/** The client's item classes the tags look at. */
export const ITEM_CLASS = { consumable: 0, container: 1, weapon: 2, armor: 4, reagent: 5, recipe: 9, quest: 12, misc: 15 } as const;
/** Item classes anyone can use: potions and food, bags, reagents, quest items, mounts and other misc items. */
export const GENERAL_ITEM_CLASSES: ReadonlySet<number> = new Set([
  ITEM_CLASS.consumable,
  ITEM_CLASS.container,
  ITEM_CLASS.reagent,
  ITEM_CLASS.quest,
  ITEM_CLASS.misc,
]);
/** Weapons and armor: gear whose fit depends on its stats. */
export const GEAR_ITEM_CLASSES: ReadonlySet<number> = new Set([ITEM_CLASS.weapon, ITEM_CLASS.armor]);
/** Stats every class wants, so they alone don't make gear a class's (`classItemScore`). */
export const STATS_EVERY_CLASS_WANTS: readonly StatKey[] = ["stamina"];

/** The client's inventory type for a tabard — anyone can wear one. */
export const INVENTORY_TYPE_TABARD = 19;

export const DEFAULT_REWARD_SHOW: RewardShow = REWARD_SHOW.mine;

export const REWARD_SHOW_LABEL: Readonly<Record<RewardShow, string>> = {
  mine: "Good for me",
  class: "My class",
  profession: "My professions",
  general: "Anyone",
  all: "Everything",
};

export const REWARD_TAG_LABEL = {
  general: "Anyone",
  other: "Not for you",
} as const;

export const REWARD_REASON = {
  classGear: "Your class can wear it and it has stats your class wants",
  classOnly: "Made for your class",
  profession: "A recipe for your profession",
  professionItem: "Needs your profession",
  general: "Anyone can use it",
  otherProfession: "For a profession you didn't pick",
  otherClass: "Only other classes can use it",
  noStats: "Your class can't wear it, or it has no stats your class wants beyond Stamina",
  statsUnknown: "Its stats aren't in our item data, so we can't tell if it suits your class",
} as const;

/** Cards the skeleton draws while the data loads. */
export const REPUTATION_SKELETON_CARDS = 3;
/** Rewards shown per faction before "Show N more". */
export const REPUTATION_REWARDS_SHOWN = 8;
/** Quests and creatures shown per faction under "How to earn it" (the data keeps each side's top 5). */
export const REPUTATION_EARN_SHOWN = 5;

export const REPUTATION_TEXT = {
  title: "Reputation rewards",
  subtitle: "Items and recipes you can only buy or earn at a certain standing with a faction — where to get them and whether they're good for you.",
  loadError: "Couldn't load the reputation rewards.",
  empty: "No rewards match these filters.",
  noVendor: "Who sells it isn't in our data yet.",
  noEarn: "How to earn this reputation isn't in our data yet.",
  instanceVendor: "Inside the instance",
  priceUnknown: "Price not known",
  classicOnly: "Classic item — not in the Forever game files, so Forever may not have it.",
  otherSide: (n: number) => `${n} ${n === 1 ? "reward" : "rewards"} only the other side can earn ${n === 1 ? "is" : "are"} hidden.`,
} as const;

/** The data's load states (`ReputationState.status`). */
export const REPUTATION_STATUS = { loading: "loading", ready: "ready", error: "error" } as const;
