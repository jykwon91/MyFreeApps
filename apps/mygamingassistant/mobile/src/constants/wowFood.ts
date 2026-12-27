import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { RETRY_MESSAGES } from "./retry";

export const FOOD_PAGE_PATH = "/wow-forever/food" satisfies GameFeature["path"];
export const FOOD_TITLE = "What should I eat?";
export const FOOD_DETAIL_TITLE = "Food";

export const FOOD_TEST_ID = "wow-food";
export const FOOD_DETAIL_TEST_ID = "wow-food-detail";
export const FOOD_TEST_IDS = {
  inputs: "wow-food-inputs",
  summary: "wow-food-summary",
  restore: "wow-food-restore",
  restoreOption: "wow-food-restore-option",
  restoreMage: "wow-food-restore-mage",
  cooked: "wow-food-cooked",
  topPick: "wow-food-top-pick",
  pickRow: "wow-food-pick-row",
  priceLine: "wow-food-price-line",
  trainTarget: "wow-food-train-target",
  nextUpgrade: "wow-food-next-upgrade",
  runnersUp: "wow-food-runners-up",
  empty: "wow-food-empty",
  header: "wow-food-header",
  effect: "wow-food-effect",
  recipe: "wow-food-recipe",
  prices: "wow-food-prices",
  reagents: "wow-food-reagents",
  directionsSkeleton: "wow-food-directions-skeleton",
  reagent: "wow-food-reagent",
  cookAt: "wow-food-cook-at",
  notFound: "wow-food-not-found",
} as const;

/** What the loading outlines draw: the picker's two restore columns' rows and its runners-up, and the food page's sections. */
export const FOOD_SKELETON = { restoreRows: 3, runnersUp: 3, reagents: 2 } as const;
export const FOOD_ICON_SIZE = 32;
export const FOOD_ROW_ICON_SIZE = 24;
/** The runners-up show this many, and this many on "Show more". */
export const FOOD_RUNNERS_UP = { first: 3, more: 8 } as const;
/** The most "Same effect" foods named before "and N more". */
export const FOOD_SAME_AS_SHOWN = 3;
/** The pick is read out once the typing stops, not at every digit. */
export const FOOD_ANNOUNCE_DELAY_MS = 800;

/** The phone's own words for the food screens; those the website says too are in the shared copy. */
export const FOOD_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading food",
  loadingFood: "Loading this food",
  loadError: "Couldn't load the food.",
  loadFoodError: "Couldn't load this food.",
  withoutPrices: "showing the food without prices",
  levelLabel: "Level",
  classLabel: "Class",
  specLabel: "Spec",
  skillLabel: "Cooking skill (optional)",
  skillHint: "Leave it empty to see the best food whatever your Cooking is.",
  activityLabel: "What are you doing?",
  anySpec: "Leveling (any)",
  enterLevel: "Enter a level to see what to cook.",
  noLevelStatus: "Enter a level to see the best food.",
  nothingFits: "Nothing fits yet.",
  bestPick: (name: string) => `Best pick: ${name}.`,
  echo: (who: string, activity: string, skill: number | null) => `Best food for ${who} ${activity}${skill === null ? "" : ` with Cooking ${skill}`}.`,
  restoreTitle: { food: "Food", drink: "Drink" },
  restoreSubtitle: { food: "Gives health back while you sit", drink: "Gives mana back while you sit" },
  nothingAtLevel: "Nothing at your level yet.",
  auctionHouse: "Auction house",
  optionFacts: (level: number, way: string) => `Level ${level} · ${way}`,
  cookedHeading: "Cooked food for your activity",
  nothingHelps: "Nothing you can eat at this level helps with that yet.",
  bestPickTag: "Best pick",
  trainHeading: "Worth training for",
  trainLine: (cookingSkill: number) => `is better, but your Cooking is ${cookingSkill}.`,
  nextUpgrade: (level: number) => `Next upgrade at level ${level}`,
  alsoGood: "Also good",
  showMore: "Show more",
  showingMore: (count: number) => `Showing ${count} more foods`,
  sameEffect: "Same effect:",
  moreFoods: (count: number) => `and ${count} more`,
  cook: "Cook",
  buy: "Buy",
  pickLabel: (name: string, effect: string) => (effect ? `${name}, ${effect}` : name),
  notFoundTitle: "Food not found",
  notFoundMessage: "There's no food with that link. Pick one from What should I eat?",
  seeEvery: "Pick a food",
  eatAtLevel: (level: number) => `Eat at level ${level}`,
  whatItDoes: "What it does",
  wellFed: (buff: string, duration: string) => `Well Fed: ${buff} for ${duration}`,
  xpBonus: (pct: number) => `+${pct}% XP from kills while Well Fed`,
  learnRecipe: "Learn the recipe",
  findTrainer: "Find a Cooking trainer in the Cooking guide",
  trainerTeaches: "Any Cooking trainer teaches it — no recipe to buy.",
  needsItem: "Needs the item",
  needsRecipe: "Needs a recipe item.",
  buyOrCook: "Buy or cook?",
  ingredientsCost: "Ingredients for one cook",
  buyAtAuction: (name: string) => `Buy ${name} at the auction house`,
  recipeCost: (recipe: string) => `The recipe (${recipe})`,
  notTheFullCost: (missing: readonly string[]) => `Not the full cost. Not counted, no auction price: ${missing.join(", ")}`,
  whatYouNeed: "What you need",
  whereToCook: "Where to cook it",
  factionNote: (faction: string) => `${faction} vendors and quests are listed first.`,
  changeFaction: "Change your faction under Your character.",
  questLevel: (level: number) => `level ${level} quest`,
  questReward: "Quest reward",
  fishFor: "Fish for it in",
  aboutPicker: "Where this comes from",
  aboutFood: "Where this comes from",
} as const;
