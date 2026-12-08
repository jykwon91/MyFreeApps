import { useCallback, useMemo } from "react";
import { readLegacyPlan, writeLegacyPlan } from "../lib/legacy/legacyPlanParams";
import { addRank, emptyPlan, removeRank } from "../lib/legacy/legacyRules";
import type { LegacyData } from "../types/legacy/legacyData";
import type { LegacyPlan } from "../types/legacy/legacyPlan";
import type { LegacyPlanState } from "../types/legacy/legacyPlanState";
import { useWowSearchParams } from "./useWowSearchParams";

/**
 * The planner's plan, kept in the URL (`?b=`) so the address is the share
 * link. Every change replaces the history entry — Back leaves the planner
 * rather than undoing points.
 */
export function useLegacyPlan(data: LegacyData): LegacyPlanState {
  const [params, setParams] = useWowSearchParams();
  const { plan, broken } = useMemo(() => readLegacyPlan(params, data), [params, data]);

  const change = useCallback(
    (update: (plan: LegacyPlan) => LegacyPlan) => {
      setParams((prev) => writeLegacyPlan(prev, update(readLegacyPlan(prev, data).plan)), { replace: true });
    },
    [setParams, data],
  );

  const add = useCallback(
    (tree: number, node: number) => change((p) => addRank(data.trees, p, data.cap, tree, node)),
    [change, data],
  );
  const remove = useCallback(
    (tree: number, node: number) => change((p) => removeRank(data.trees, p, data.cap, tree, node)),
    [change, data],
  );
  const reset = useCallback(() => change(() => emptyPlan(data.trees)), [change, data]);
  const restore = useCallback((previous: LegacyPlan) => change(() => previous), [change]);

  return { plan, brokenLink: broken, add, remove, reset, restore };
}
