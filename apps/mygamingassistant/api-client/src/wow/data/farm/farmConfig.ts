import { RECIPES_PAGE_PATH } from "../recipes/recipesConfig";
import { FARM_METHOD, type FarmMethod } from "../../types/farm/farmMethod";
import { FARM_MOB_KIND, type FarmMobKind } from "../../types/farm/farmMobKind";

/** The "Farm the materials" page of one recipe. */
export const FARM_PAGE_PATH = `${RECIPES_PAGE_PATH}/farm`;

/** The page's URL keys: the recipe's key, and "only mobs I can farm at my level". */
export const FARM_PARAMS = { recipe: "r", fits: "fit" } as const;

/** Beasts shown before more are asked for: the closest few, so the list stays short. */
export const SKINNING_BEASTS_SHOWN = 4;

export const SKINNING_TEXT = {
  listLabel: "Where to skin it",
  hint: "Where to skin it — the % is the chance per skin.",
  showMore: (hidden: number) => `Show ${hidden} more places to skin`,
} as const;

/** Farm rows shown before "Show all". */
export const SHOWN_FARM_MOBS = 5;

/** How many levels of "made from something you make" get their own sections. */
export const MAX_FARM_DEPTH = 3;

/** The profession named when a smelt makes the material. */
export const SMELTING_PROFESSION = "Mining";

/** A recipe whose name starts with this swaps one material for another. */
export const TRANSMUTE_PREFIX = "Transmute";

export const FARM_METHOD_LABEL: Readonly<Record<FarmMethod, string>> = {
  [FARM_METHOD.buy]: "Vendor",
  [FARM_METHOD.make]: "Crafted",
  [FARM_METHOD.gather]: "Gather",
  [FARM_METHOD.skin]: "Skinning",
  [FARM_METHOD.drops]: "Drops",
  [FARM_METHOD.other]: "Other",
  [FARM_METHOD.unknown]: "Unknown",
};

type OtherKind = Exclude<FarmMobKind, typeof FARM_MOB_KIND.farm>;

/** Why a mob is left out of the ranking, on its row. */
export const FARM_KIND_NOTE: Readonly<Record<OtherKind, string>> = {
  [FARM_MOB_KIND.elite]: "Elite",
  [FARM_MOB_KIND.rare]: "Rare spawn",
  [FARM_MOB_KIND.boss]: "Boss",
  [FARM_MOB_KIND.few]: "Only a few spawns",
  [FARM_MOB_KIND.slow]: "Slow to respawn",
  [FARM_MOB_KIND.town]: "Town guard or citizen",
  [FARM_MOB_KIND.reputation]: "Killing it costs reputation",
  [FARM_MOB_KIND.scripted]: "Quest, event or service NPC",
};

/** The same reasons, counted: "3 elite, 2 rare". */
export const FARM_KIND_COUNT: Readonly<Record<OtherKind, string>> = {
  [FARM_MOB_KIND.elite]: "elite",
  [FARM_MOB_KIND.rare]: "rare",
  [FARM_MOB_KIND.boss]: "boss",
  [FARM_MOB_KIND.few]: "with only a few spawns",
  [FARM_MOB_KIND.slow]: "slow to respawn",
  [FARM_MOB_KIND.town]: "town",
  [FARM_MOB_KIND.reputation]: "that cost reputation",
  [FARM_MOB_KIND.scripted]: "quest, event or service",
};

/** What another WoW Forever page says about a material the Classic data doesn't place. */
export const FARM_MATERIAL_NOTES: Readonly<Record<number, { text: string; to: string; linkLabel: string }>> = {
  // Stranglevine.
  249274: {
    text: "The herbalism guide lists it as one of WoW Forever's scarce materials.",
    to: "/wow-forever/professions?p=herbalism",
    linkLabel: "Herbalism guide",
  },
};

export const FARM_TEXT = {
  title: "Farm the materials",
  subtitleNone: "Where each material of a recipe comes from.",
  backToRecipes: "Back to Recipes",
  rowLink: "Want to farm the materials instead?",
  rowLinkHint: "Where each one drops, best drop rate first",
  back: "Back to the recipe",
  search: "Search recipes",
  loadError: "The drop data didn't load.",
  notFound: "We couldn't find that recipe.",
  levelHint: "Set your level to see which mobs are too high for you.",
  fitsLevel: "Only mobs I can farm at my level",
  jumpLabel: "Materials",
  recipeAmounts: "Amounts are for one craft.",
  mobsHeading: "Mobs that drop it",
  mobsOrder: "Highest drop chance per kill first.",
  outlier: "The first one is far above every other mob in the data, and it hasn't been checked in game.",
  noFarm: "No open-world mob is worth farming for it.",
  vendorMobs: "Mobs also drop it",
  otherMobs: "Not in the ranking",
  inside: "In dungeons and raids",
  loop: "It's made from something that is made from it, so that part isn't broken down again.",
} as const;
