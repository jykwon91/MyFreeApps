import { useCallback, useMemo } from "react";
import { useWowSearchParams } from "./useWowSearchParams";
import {
  DEFAULT_GOAL_TARGET,
  GOALS_PARAM,
  GOAL_PLANNER_STORAGE_KEY,
  RECIPES_PARAM,
} from "../data/goalPlanner/goalPlannerConfig";
import { readSavedSkill } from "../lib/professions/savedSkill";
import { useSelectedCharacter } from "./useSelectedCharacter";
import { characterSkillIn } from "../lib/character/characterSkill";
import {
  NO_GOALS,
  formatGoalsParam,
  formatRecipesParam,
  parseGoalsParam,
  parseRecipesParam,
  parseStoredGoals,
} from "../lib/goalPlanner/goalParams";
import { isCraftingProfession } from "../lib/guideProfession";
import type { CharacterResponse } from "../types/character/characterResponse";
import { readStored, writeStored } from "../lib/platform/deviceStorage";
import type { GoalPlannerGoals } from "../types/goalPlanner/goalPlannerGoals";
import type { PlannerProfession } from "../types/goalPlanner/plannerProfession";
import type { ProfessionGoal } from "../types/goalPlanner/professionGoal";

export interface GoalPlannerGoalsState {
  goals: GoalPlannerGoals;
  addProfession: (profession: PlannerProfession) => void;
  removeProfession: (profession: PlannerProfession) => void;
  setGoal: (profession: PlannerProfession, change: Partial<Pick<ProfessionGoal, "current" | "target">>) => void;
  addRecipe: (key: string) => void;
  removeRecipe: (key: string) => void;
}

/** Your skill on that profession's guide when you've typed one, else the selected character's; 0 (not learned) otherwise. */
function startingSkill(profession: PlannerProfession, character: CharacterResponse | undefined): number {
  const typed = isCraftingProfession(profession) ? readSavedSkill(profession) : null;
  return typed ?? (character ? characterSkillIn(character, profession) : null) ?? 0;
}

/** The goals a query holds; with neither param, the saved ones. */
function goalsFrom(goalsText: string | null, recipesText: string | null): GoalPlannerGoals {
  if (goalsText === null && recipesText === null) return readStored(GOAL_PLANNER_STORAGE_KEY, parseStoredGoals, NO_GOALS);
  return { professions: parseGoalsParam(goalsText), recipes: parseRecipesParam(recipesText) };
}

/**
 * The Goal planner's goals. They live in the link (so a plan can be shared and
 * Back works) and are saved too, so a visit without a link picks up where you left off.
 */
export function useGoalPlannerGoals(): GoalPlannerGoalsState {
  const [params, setParams] = useWowSearchParams();
  const { character } = useSelectedCharacter();
  const goalsText = params.get(GOALS_PARAM);
  const recipesText = params.get(RECIPES_PARAM);

  const goals = useMemo(() => goalsFrom(goalsText, recipesText), [goalsText, recipesText]);

  /** Applies a change to the newest goals (not the rendered ones) and saves it; returning them as they are changes nothing. */
  const save = useCallback(
    (change: (current: GoalPlannerGoals) => GoalPlannerGoals) => {
      setParams(
        (prev) => {
          const current = goalsFrom(prev.get(GOALS_PARAM), prev.get(RECIPES_PARAM));
          const next = change(current);
          if (next === current) return prev;
          writeStored(GOAL_PLANNER_STORAGE_KEY, next);
          const out = new URLSearchParams(prev);
          out.set(GOALS_PARAM, formatGoalsParam(next.professions));
          if (next.recipes.length) out.set(RECIPES_PARAM, formatRecipesParam(next.recipes));
          else out.delete(RECIPES_PARAM);
          return out;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const addProfession = useCallback(
    (profession: PlannerProfession) =>
      save((current) => {
        if (current.professions.some((g) => g.profession === profession)) return current;
        const goal: ProfessionGoal = { profession, current: startingSkill(profession, character), target: DEFAULT_GOAL_TARGET };
        return { ...current, professions: [...current.professions, goal] };
      }),
    [save, character],
  );

  const removeProfession = useCallback(
    (profession: PlannerProfession) =>
      save((current) => ({ ...current, professions: current.professions.filter((g) => g.profession !== profession) })),
    [save],
  );

  const setGoal = useCallback(
    (profession: PlannerProfession, change: Partial<Pick<ProfessionGoal, "current" | "target">>) =>
      save((current) => ({ ...current, professions: current.professions.map((g) => (g.profession === profession ? { ...g, ...change } : g)) })),
    [save],
  );

  const addRecipe = useCallback(
    (key: string) =>
      save((current) => (current.recipes.includes(key) ? current : { ...current, recipes: [...current.recipes, key] })),
    [save],
  );

  const removeRecipe = useCallback(
    (key: string) => save((current) => ({ ...current, recipes: current.recipes.filter((k) => k !== key) })),
    [save],
  );

  return { goals, addProfession, removeProfession, setGoal, addRecipe, removeRecipe };
}
