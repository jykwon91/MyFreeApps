/** The words under and beside the plan's rows: one text for each, so the website and the phone say the same. */
import { formatPrice } from "../../crafting/matPrices";
import { GOAL_PLANNER_TEXT } from "../../data/goalPlanner/goalPlannerText";
import { PLANNER_PROFESSION_LABELS } from "../../data/goalPlanner/goalPlannerConfig";
import type { PlanCraftRow } from "../../types/goalPlanner/planCraftRow";
import type { PlanShoppingLine } from "../../types/goalPlanner/planShoppingLine";
import type { PlanStop } from "../../types/goalPlanner/planStop";
import type { PlannedLeg } from "../../types/goalPlanner/plannedLeg";
import { formatTravelTime } from "./formatTravelTime";

/** "Tailoring 40–75 · trainer teaches it at 50". */
export function craftRowSubtitle(row: PlanCraftRow): string {
  const trainer = row.trainerSkill !== null ? ` · ${GOAL_PLANNER_TEXT.trainerRecipe} ${row.trainerSkill}` : "";
  return `${PLANNER_PROFESSION_LABELS[row.profession]} ${row.from}–${row.to}${trainer}`;
}

/** "Tailoring, Cooking · or make it with Tailoring". */
export function shoppingLineSubtitle(line: PlanShoppingLine): string {
  const professions = line.professions.map((p) => PLANNER_PROFESSION_LABELS[p]).join(", ");
  return `${professions}${line.makeWith ? ` · ${GOAL_PLANNER_TEXT.makeWith} ${PLANNER_PROFESSION_LABELS[line.makeWith]}` : ""}`;
}

/** How a stop is done, and what the vendor asks when it costs something: "Buy the Expert Cookbook · 5g". */
export function stopDetailText(stop: Pick<PlanStop, "detail" | "cost">): string {
  return `${stop.detail}${stop.cost !== null ? ` · ${formatPrice(stop.cost)}` : ""}`;
}

/** How you get to a stop from the one before: "about 6 min · walk → fly to Booty Bay". */
export function legLineText(leg: PlannedLeg | null): string {
  return leg ? `${formatTravelTime(leg.seconds)} · ${leg.summary}` : GOAL_PLANNER_TEXT.noTravel;
}

/** "3 recipes to learn here". */
export function taughtCountText(count: number): string {
  return `${count} ${count === 1 ? GOAL_PLANNER_TEXT.teachesOne : GOAL_PLANNER_TEXT.teachesMany}`;
}
