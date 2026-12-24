import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { GOAL_PLANNER_PATH } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { RETRY_MESSAGES } from "./retry";

export const GOAL_PLANNER_PAGE_PATH = GOAL_PLANNER_PATH satisfies GameFeature["path"];
export const GOAL_PLANNER_TITLE = GOAL_PLANNER_TEXT.title;

export const GOAL_PLANNER_TEST_ID = "wow-goal-planner";
export const GOAL_PLANNER_TEST_IDS = {
  professions: "wow-goal-professions",
  goalCard: "wow-goal-card",
  addProfession: "wow-goal-add-profession",
  addChips: "wow-goal-add-chips",
  recipes: "wow-goal-recipes",
  recipeChip: "wow-goal-recipe-chip",
  recipeResult: "wow-goal-recipe-result",
  recipeError: "wow-goal-recipe-error",
  linkNote: "wow-goal-link-note",
  recipesNotListed: "wow-goal-recipes-not-listed",
  strip: "wow-goal-strip",
  stripSkeleton: "wow-goal-strip-skeleton",
  route: "wow-goal-route",
  empty: "wow-goal-empty",
  skeleton: "wow-goal-skeleton",
  error: "wow-goal-error",
  updating: "wow-goal-updating",
  summary: "wow-goal-summary",
  gold: "wow-goal-gold",
  travel: "wow-goal-travel",
  crafts: "wow-goal-crafts",
  pricesRetry: "wow-goal-prices-retry",
  notes: "wow-goal-notes",
  note: "wow-goal-note",
  phase: "wow-goal-phase",
  stop: "wow-goal-stop",
  stopTitle: "wow-goal-stop-title",
  stopMap: "wow-goal-stop-map",
  taught: "wow-goal-taught",
  craftRow: "wow-goal-craft-row",
  shopping: "wow-goal-shopping",
  shoppingRow: "wow-goal-shopping-row",
} as const;

export const GOAL_PLANNER_ICON_SIZE = { profession: 32, row: 24, taught: 16 } as const;
export const GOAL_PLANNER_NOTE_ICON_SIZE = 16;
/** What the loading outline draws: the stop cards of one trip and the crafting rows under them. */
export const GOAL_PLANNER_SKELETON = { tiles: 3, stops: 3, craftRows: 4 } as const;
/** A recipe already on the plan is dimmed in the search results. */
export const GOAL_PLANNER_ADDED_OPACITY = 0.6;
/** An add, a remove or a changed goal is read out with the new totals once the taps stop. */
export const GOAL_PLANNER_ANNOUNCE_DELAY_MS = 800;

/** The phone's own words for the Goal planner; those the website says too are in the shared text. */
export const GOAL_PLANNER_MESSAGES = {
  ...RETRY_MESSAGES,
  loadingPlan: "Working out your route",
  updating: "Updating the route…",
  skillLabel: (profession: string) => `${profession} skill now`,
  skillHint: `${GOAL_PLANNER_TEXT.currentHint}. The route updates when you leave the field.`,
  goalLabel: (profession: string) => `${profession} goal`,
  removeLabel: (name: string) => `${GOAL_PLANNER_TEXT.remove} ${name}`,
  addLabel: (profession: string) => `Add ${profession}`,
  added: (name: string) => `Added ${name}`,
  removed: (name: string) => `Removed ${name}`,
  changed: (name: string) => `Changed ${name}`,
  recipeResultLabel: (name: string, profession: string, skill: number) => `${name}, ${profession} ${skill}`,
  recipeAdded: "Already on your plan",
  recipeAddHint: "Adds it to your plan",
  recipeMatches: (shown: number) => `${shown} ${shown === 1 ? "recipe matches" : "recipes match"}`,
  recipeSearchClear: "Clear search",
  linkIgnored: (professions: number, recipes: number) => {
    const parts = [
      professions > 0 ? `${professions} ${professions === 1 ? "profession goal" : "profession goals"}` : null,
      recipes > 0 ? `${recipes} ${recipes === 1 ? "recipe" : "recipes"}` : null,
    ].filter((part): part is string => part !== null);
    return `This link had ${parts.join(" and ")} the planner couldn't read, so ${professions + recipes === 1 ? "it was" : "they were"} left out.`;
  },
  recipesNotListed: (count: number) => `${count} ${count === 1 ? "recipe" : "recipes"} you picked ${count === 1 ? "isn't" : "aren't"} in the recipe list, so ${count === 1 ? "it was" : "they were"} left out.`,
  stripLabel: (summary: string) => `${GOAL_PLANNER_TEXT.planHeading}: ${summary}`,
  shoppingLabel: (count: number) => `${GOAL_PLANNER_TEXT.shoppingHeading}, ${count}`,
  switchedFaction: (faction: string) => `Switched to ${faction}`,
  shoppingCount: (count: number) => `${count} ${count === 1 ? "material" : "materials"}`,
  stripHint: "Scrolls to your route",
  pricesRetry: "Try the prices again",
  pricesRetrying: "Trying again…",
  stopNumber: (n: number) => `${n}.`,
} as const;
