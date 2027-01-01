import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { CHANGES_PATH } from "@mygamingassistant/api-client/wow/data/changes/changeFeedConfig";
import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CLASSES_PATH } from "@mygamingassistant/api-client/wow/data/classes/classesConfig";
import { DOWNRANK_PATH } from "@mygamingassistant/api-client/wow/data/downrank/downrankConfig";
import { FARM_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { DROP_RECIPES_PATH } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { GUILD_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { HUNTER_PETS_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { ITEM_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageConfig";
import { MACROS_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/macros/macroClassFilter";
import { RACES_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { SPELLBOOK_PATH } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookConfig";
import { TALENTS_PATH } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { ADVISOR_PAGE_PATH } from "./wowAdvisor";
import { ASK_PAGE_PATH } from "./wowAsk";
import { AUCTION_HOUSE_PATH } from "./wowAuctionHouse";
import { BUILDS_PAGE_PATH } from "./wowBuilds";
import { GEAR_PAGE_PATH } from "./wowGear";
import { GOAL_PLANNER_PAGE_PATH } from "./wowGoalPlanner";
import { MAP_PAGE_PATH } from "./wowMap";
import { PRE_BIS_PAGE_PATH } from "./wowPreBis";
import { RAID_PREP_PAGE_PATH } from "./wowRaidPrep";
import { COMPARE_PAGE_PATH } from "./wowCompare";
import { CRATES_PATH } from "./wowCrates";
import { DUNGEONS_PAGE_PATH } from "./wowDungeons";
import { FOOD_PAGE_PATH } from "./wowFood";
import { GOLD_PAGE_PATH } from "./wowGold";
import { SUGGEST_PAGE_PATH } from "./wowSuggest";
import { LEGACY_PAGE_PATH } from "./wowLegacy";
import { LIBRARY_PAGE_PATH } from "./wowLibrary";
import { PROFESSIONS_PAGE_PATH } from "./wowProfessions";
import { RECIPES_PAGE_PATH } from "./wowRecipes";
import { QUESTS_PATH } from "./wowQuests";
import { RARES_PAGE_PATH } from "./wowRares";
import { REPUTATION_PAGE_PATH } from "./wowReputation";
import { VENDORS_PAGE_PATH } from "./wowVendors";
import { TRAINERS_PATH } from "./wowTrainers";
import { WRITS_PATH } from "./wowWrits";

export const SERVER_STATUS_PAGE_PATH = "/wow-forever/server-status";

/** The WoW Forever pages the phone has. A page joins the menu, the Games tab and the screen map together. */
export const PHONE_WOW_PAGES: ReadonlySet<GameFeature["path"]> = new Set([
  ADVISOR_PAGE_PATH,
  ASK_PAGE_PATH,
  AUCTION_HOUSE_PATH,
  BUILDS_PAGE_PATH,
  CHANGES_PATH,
  CHARACTER_PAGE_PATH,
  CLASSES_PATH,
  DOWNRANK_PATH,
  HUNTER_PETS_PAGE_PATH,
  ITEM_PAGE_PATH,
  MACROS_PAGE_PATH,
  RACES_PAGE_PATH,
  SERVER_STATUS_PAGE_PATH,
  SPELLBOOK_PATH,
  WRITS_PATH,
  CRATES_PATH,
  COMPARE_PAGE_PATH,
  LEGACY_PAGE_PATH,
  LIBRARY_PAGE_PATH,
  RARES_PAGE_PATH,
  QUESTS_PATH,
  DUNGEONS_PAGE_PATH,
  FOOD_PAGE_PATH,
  GEAR_PAGE_PATH,
  GOAL_PLANNER_PAGE_PATH,
  GOLD_PAGE_PATH,
  MAP_PAGE_PATH,
  PRE_BIS_PAGE_PATH,
  RAID_PREP_PAGE_PATH,
  SUGGEST_PAGE_PATH,
  TALENTS_PATH,
  DROP_RECIPES_PATH,
  PROFESSIONS_PAGE_PATH,
  RECIPES_PAGE_PATH,
  VENDORS_PAGE_PATH,
  REPUTATION_PAGE_PATH,
  TRAINERS_PATH,
]);

/** Pages the phone has that are not in the menu: opened from another page (Recipes, a character's guild badge). */
export const PHONE_WOW_SUBPAGES: ReadonlySet<string> = new Set([FARM_PAGE_PATH, GUILD_PAGE_PATH]);

/** Menu pages that also have a page per entry, one segment below them. */
export const PHONE_WOW_DETAIL_PAGES: ReadonlySet<GameFeature["path"]> = new Set([BUILDS_PAGE_PATH, CHARACTER_PAGE_PATH, CLASSES_PATH, DUNGEONS_PAGE_PATH, FOOD_PAGE_PATH, ITEM_PAGE_PATH, QUESTS_PATH, RACES_PAGE_PATH, SPELLBOOK_PATH, TALENTS_PATH, TRAINERS_PATH]);

/**
 * Menu lines of the phone's own, where the website's description names things the app doesn't have yet or runs past
 * the row's two lines.
 */
export const PHONE_WOW_DESCRIPTIONS: Readonly<Partial<Record<GameFeature["path"], string>>> = {
  [ADVISOR_PAGE_PATH]: "What your character should do next, ranked.",
  [ASK_PAGE_PATH]: "Ask where things are, or about rares and gold.",
  [AUCTION_HOUSE_PATH]: "What any item sells for on the auction house.",
  [BUILDS_PAGE_PATH]: "Talents, best gear per slot and where to get it.",
  [CHANGES_PATH]: "What Forever changed, old and new side by side.",
  [CHARACTER_PAGE_PATH]: "Look up a character: gear, stats, professions.",
  [CLASSES_PATH]: "Roles, races, proficiencies and Forever changes.",
  [DOWNRANK_PATH]: "The best rank per mana and per second.",
  [HUNTER_PETS_PAGE_PATH]: "Pet families, abilities and tamable beasts.",
  [ITEM_PAGE_PATH]: "Search gear by name, slot, type and level.",
  [MACROS_PAGE_PATH]: "Class, hover-cast and tag macros to copy.",
  [RACES_PAGE_PATH]: "Factions, classes and racial traits.",
  [SPELLBOOK_PATH]: "Each class's spells: ranks, levels, costs, tooltips.",
  [WRITS_PATH]: "Each writ and its item, priced, cheapest first.",
  [CRATES_PATH]: "Each crate's cheapest fill and cost per reward.",
  [COMPARE_PAGE_PATH]: "Score two or more items for your class and spec.",
  [LEGACY_PAGE_PATH]: "Plan Legacy talents, tick challenges, see rank rewards.",
  [LIBRARY_PAGE_PATH]: "Every library book, and the ones you've found.",
  [RARES_PAGE_PATH]: "Where rares spawn, their drops, a list to tick.",
  [QUESTS_PATH]: "Who gives each quest, what to do, what you get.",
  [DUNGEONS_PAGE_PATH]: "Levels, entrances, quests, bosses and loot.",
  [FOOD_PAGE_PATH]: "What to eat and drink, and the best food to cook.",
  [GEAR_PAGE_PATH]: "The top items per slot for your class and level.",
  [GOAL_PLANNER_PAGE_PATH]: "One route and shopping list for your professions.",
  [GOLD_PAGE_PATH]: "A plan for your level, where to farm, what to sell.",
  [MAP_PAGE_PATH]: "Find an NPC, service or place and see it on the map.",
  [PRE_BIS_PAGE_PATH]: "Best pre-raid gear and enchants, and how to get them.",
  [RAID_PREP_PAGE_PATH]: "Get ready: Barrow Deeps, Hyjal Summit, Onyxia's Lair.",
  [SUGGEST_PAGE_PATH]: "Tell me what's missing, and add your vote to ideas.",
  [TALENTS_PATH]: "Plan a talent build at any level and share it.",
  [DROP_RECIPES_PATH]: "Recipes only monsters drop, where, and the odds.",
  [PROFESSIONS_PAGE_PATH]: "Train each profession and level it to 300, priced.",
  [RECIPES_PAGE_PATH]: "Search every recipe: materials and where to learn it.",
  [VENDORS_PAGE_PATH]: "Gear worth buying for your class, and where.",
  [REPUTATION_PAGE_PATH]: "Rewards for each faction standing, and where to buy.",
  [TRAINERS_PATH]: "Spells and ranks by level, and where to train them.",
};

/**
 * Pages whose picture on the phone isn't the registry's `iconName`, because another page already uses that one here (the menu
 * gives every page its own). Only the phone changes: the website's tile keeps the registry's.
 */
export const PHONE_WOW_ICON_NAMES: Readonly<Partial<Record<GameFeature["path"], GameFeature["iconName"]>>> = {
  [ADVISOR_PAGE_PATH]: "Compass",
  [BUILDS_PAGE_PATH]: "Shield",
  [TRAINERS_PATH]: "Swords",
};

/** The menu's route inside the WoW stack. */
export const WOW_MENU_ROUTE = "index";

export const WOW_GAME_NAME = "WoW Forever";

export const WOW_MENU_MESSAGES = {
  moreComing: "More WoW Forever pages are coming to the app.",
  statusFailed: "Couldn't check the servers",
  loading: "Checking the servers",
} as const;

/**
 * The pages the Games tab names under WoW Forever, in this order, once the phone has them. A fixed list, so adding a page to the menu
 * never changes the headline; the rest are "& more".
 */
export const PHONE_TAGLINE_PAGES: readonly GameFeature["path"][] = [CHARACTER_PAGE_PATH, SPELLBOOK_PATH, CLASSES_PATH];
export const PHONE_TAGLINE_MORE = "& more";

export const WOW_MENU_ICON_SIZE = 24;
export const WOW_MENU_SKELETON_WIDTH = "60%";
