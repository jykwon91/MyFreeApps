import { formatCost, formatPrice } from "../../crafting/matPrices";
import { GOAL_PLANNER_TEXT } from "../../data/goalPlanner/goalPlannerText";
import { formatTravelTime } from "./formatTravelTime";
import type { GoalPlan } from "../../types/goalPlanner/goalPlan";

export interface PlanStat {
  value: string;
  detail: string;
}

export interface PlanSummary {
  gold: PlanStat;
  travel: PlanStat;
  crafts: PlanStat;
  /** The number behind `crafts.value`, for the one-line text that says "1 craft". */
  craftCount: number;
}

const NO_VALUE = "—";

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The plan's three headline numbers, as text. Without auction prices there's no gold figure. */
export function planSummary(plan: GoalPlan, withoutPrices: boolean): PlanSummary {
  const stops = plan.phases.reduce((n, p) => n + p.stops.length, 0);
  const gold = plan.materialsCost + plan.vendorCost;
  const floor = plan.costUnknown ? "at least " : "";
  return {
    gold: withoutPrices
      ? { value: NO_VALUE, detail: "Auction prices didn't load" }
      : { value: `${floor}${formatCost(gold)}`, detail: `Materials ${formatCost(plan.materialsCost)} · recipes and books ${formatPrice(plan.vendorCost)}` },
    travel: { value: formatTravelTime(plan.travelSeconds), detail: `${plural(stops, "stop", "stops")}, ${plural(plan.phases.length, "trip", "trips")}` },
    craftCount: plan.crafts,
    crafts: { value: String(plan.crafts), detail: `expected, across ${plural(plan.professions.length, "profession", "professions")}` },
  };
}

/** The three headline numbers on one line, for a place with room for no more: "Gold ~1g 20s · Travel about 5 min · 12 crafts". */
export function planSummaryLine(summary: PlanSummary): string {
  return `${GOAL_PLANNER_TEXT.goldTitle} ${summary.gold.value} · ${GOAL_PLANNER_TEXT.travelTitle} ${summary.travel.value} · ${plural(summary.craftCount, "craft", "crafts")}`;
}
