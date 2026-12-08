import { LEGACY_PAGE_PATH, LEGACY_PLAN_PARAM } from "../../data/legacy/legacyConfig";
import { decodeLegacyPlan, encodeLegacyPlan } from "./legacyPlanCode";
import { emptyPlan } from "./legacyRules";
import type { LegacyData } from "../../types/legacy/legacyData";
import type { LegacyPlan } from "../../types/legacy/legacyPlan";
import type { LegacyPlanRead } from "../../types/legacy/legacyPlanRead";

/** The plan a query names; a `?b=` no character could have reads as an empty, broken plan. */
export function readLegacyPlan(params: URLSearchParams, data: LegacyData): LegacyPlanRead {
  const code = params.get(LEGACY_PLAN_PARAM);
  const decoded = code ? decodeLegacyPlan(code, data.trees, data.cap) : null;
  return { plan: decoded ?? emptyPlan(data.trees), broken: Boolean(code) && decoded === null };
}

/** `params` with the plan written (an empty plan leaves `?b=` out). */
export function writeLegacyPlan(params: URLSearchParams, plan: LegacyPlan): URLSearchParams {
  const next = new URLSearchParams(params);
  const code = encodeLegacyPlan(plan);
  if (code) next.set(LEGACY_PLAN_PARAM, code);
  else next.delete(LEGACY_PLAN_PARAM);
  return next;
}

/** The planner's address for a plan, made from the plan alone (share and copy links use it). */
export function legacyPlanHref(plan: LegacyPlan): string {
  const query = writeLegacyPlan(new URLSearchParams(), plan).toString();
  return query ? `${LEGACY_PAGE_PATH}?${query}` : LEGACY_PAGE_PATH;
}
