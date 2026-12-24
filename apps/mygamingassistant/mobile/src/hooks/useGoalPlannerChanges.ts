import { playerFactionLabel } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { PLANNER_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import type { GoalPlannerGoalsState } from "@mygamingassistant/api-client/wow/hooks/useGoalPlannerGoals";
import type { PlannerProfession } from "@mygamingassistant/api-client/wow/types/goalPlanner/plannerProfession";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useCallback, useEffect, useRef, useState } from "react";
import { GOAL_PLANNER_MESSAGES } from "../constants/wowGoalPlanner";

export interface GoalPlannerChange {
  /** "Added Tailoring": what the latest edit was; null before any. */
  text: string | null;
  /** Counts the edits, so the same words are read again for another one. */
  count: number;
}

export type GoalPlannerEdits = Pick<GoalPlannerGoalsState, "addProfession" | "removeProfession" | "setGoal"> & {
  addRecipe: (entry: RecipeEntry) => void;
  removeRecipe: (entry: RecipeEntry) => void;
};

/**
 * The goals' edits, each also remembered as the latest change so the screen can read it out with the new totals.
 * Switching faction (here or by the character reset) re-plans too, so it is remembered the same way.
 */
export function useGoalPlannerChanges(goals: GoalPlannerGoalsState, faction: PlayerFaction): { change: GoalPlannerChange; edits: GoalPlannerEdits } {
  const [change, setChange] = useState<GoalPlannerChange>({ text: null, count: 0 });
  const note = useCallback((text: string) => setChange((current) => ({ text, count: current.count + 1 })), []);
  const [seenFaction, setSeenFaction] = useState(faction);
  if (faction !== seenFaction) {
    setSeenFaction(faction);
    note(GOAL_PLANNER_MESSAGES.switchedFaction(playerFactionLabel(faction)));
  }
  const { addProfession, removeProfession, setGoal, addRecipe, removeRecipe } = goals;
  // The goals as last drawn: a field that commits as its card goes away must not read as an edit of a profession already removed.
  const latest = useRef(goals.goals);
  const drawn = goals.goals;
  useEffect(() => {
    latest.current = drawn;
  }, [drawn]);
  const edits: GoalPlannerEdits = {
    addProfession: (profession: PlannerProfession) => {
      addProfession(profession);
      note(GOAL_PLANNER_MESSAGES.added(PLANNER_PROFESSION_LABELS[profession]));
    },
    removeProfession: (profession) => {
      // Dropped here, not on the next render: a skill still being typed commits as its card unmounts, and must find the profession gone.
      latest.current = { ...latest.current, professions: latest.current.professions.filter((g) => g.profession !== profession) };
      removeProfession(profession);
      note(GOAL_PLANNER_MESSAGES.removed(PLANNER_PROFESSION_LABELS[profession]));
    },
    setGoal: (profession, next) => {
      const on = latest.current.professions.find((g) => g.profession === profession);
      if (!on || ((next.current === undefined || next.current === on.current) && (next.target === undefined || next.target === on.target))) return;
      setGoal(profession, next);
      note(GOAL_PLANNER_MESSAGES.changed(PLANNER_PROFESSION_LABELS[profession]));
    },
    addRecipe: (entry) => {
      addRecipe(entry.key);
      note(GOAL_PLANNER_MESSAGES.added(entry.name));
    },
    removeRecipe: (entry) => {
      removeRecipe(entry.key);
      note(GOAL_PLANNER_MESSAGES.removed(entry.name));
    },
  };
  return { change, edits };
}
