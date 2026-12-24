import { GOAL_SEPARATOR, RECIPE_SEPARATOR } from "../../data/goalPlanner/goalPlannerConfig";
import { parseGoalsParam, parseRecipesParam } from "./goalParams";

function partsIn(text: string | null, separator: string): number {
  return text ? text.split(separator).filter((part) => part !== "").length : 0;
}

export interface IgnoredGoalParts {
  professions: number;
  recipes: number;
}

/** How many of a link's profession goals and recipes can't be read (or repeat an earlier one), so a link can say what it left out. */
export function ignoredGoalParts(goalsText: string | null, recipesText: string | null): IgnoredGoalParts {
  return {
    professions: partsIn(goalsText, GOAL_SEPARATOR) - parseGoalsParam(goalsText).length,
    recipes: partsIn(recipesText, RECIPE_SEPARATOR) - parseRecipesParam(recipesText).length,
  };
}
