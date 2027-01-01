import { useCallback, useMemo } from "react";
import { readLegacyPlan, writeLegacyPlan } from "../lib/legacy/legacyPlanParams";
import { addBlock, emptyPlan, removeBlock, totalSpent, withRank } from "../lib/legacy/legacyRules";
import type { LegacyChangeResult } from "../types/legacy/legacyChangeResult";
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

  /** Runs one point's change against the newest query, and says what it did (the setter calls `update` once, before it returns). */
  const changePoint = useCallback(
    (tree: number, node: number, delta: 1 | -1): LegacyChangeResult => {
      const outcome: { result?: LegacyChangeResult } = {};
      change((read) => {
        const block = (delta === 1 ? addBlock : removeBlock)(data.trees, read, data.cap, tree, node);
        if (block) {
          outcome.result = { ok: false, block };
          return read;
        }
        const next = withRank(read, tree, node, delta);
        outcome.result = { ok: true, rank: next[tree][node], pointsLeft: data.cap - totalSpent(next) };
        return next;
      });
      if (!outcome.result) throw new Error("The search params setter didn't run the update");
      return outcome.result;
    },
    [change, data],
  );

  const add = useCallback((tree: number, node: number) => changePoint(tree, node, 1), [changePoint]);
  const remove = useCallback((tree: number, node: number) => changePoint(tree, node, -1), [changePoint]);
  const reset = useCallback(() => change(() => emptyPlan(data.trees)), [change, data]);
  const restore = useCallback(
    (previous: LegacyPlan): boolean => {
      const outcome = { restored: false };
      // Only while the planner still stands where Reset left it: points spent since belong to the player, and an old plan must not overwrite them.
      change((read) => {
        outcome.restored = totalSpent(read) === 0;
        return outcome.restored ? previous : read;
      });
      return outcome.restored;
    },
    [change],
  );

  return { plan, brokenLink: broken, add, remove, reset, restore };
}
