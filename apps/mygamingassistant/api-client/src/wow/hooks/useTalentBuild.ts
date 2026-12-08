import { useCallback, useMemo } from "react";
import { MAX_TALENT_LEVEL } from "../data/talents/talentConfig";
import { removeFromOrder, settleOrder } from "../lib/talents/talentOrderCode";
import { readTalentBuild, writeTalentBuild } from "../lib/talents/talentBuildParams";
import { addBlock, addPoint, emptyBuild, minimumLevel, removeBlock, removePoint, totalPoints } from "../lib/talents/talentRules";
import type { TalentBuildSnapshot } from "../types/talents/talentBuildSnapshot";
import type { TalentBuildState } from "../types/talents/talentBuildState";
import type { TalentTree } from "../types/talents/talentTree";
import { useWowSearchParams } from "./useWowSearchParams";

function nextOrder(read: TalentBuildSnapshot, tree: number, talent: number): TalentBuildSnapshot["order"] {
  const base = read.order ?? (totalPoints(read.build) === 0 ? [] : null);
  return base === null ? null : [...base, [tree, talent]];
}

/**
 * The calculator's build, level and spend order, kept in the URL (`?b=`,
 * `?lvl=`, `?o=`) so the address is the share link. Every change replaces the
 * history entry — Back leaves the calculator rather than undoing points.
 */
export function useTalentBuild(trees: readonly TalentTree[]): TalentBuildState {
  const [params, setParams] = useWowSearchParams();
  const { build, level, broken, order } = useMemo(() => readTalentBuild(params, trees), [params, trees]);

  const change = useCallback(
    (update: (read: TalentBuildSnapshot) => TalentBuildSnapshot | null) => {
      setParams(
        (prev) => {
          const next = update(readTalentBuild(prev, trees));
          // null: the change was refused, so nothing else (the spend order) moves either.
          return next ? writeTalentBuild(prev, next.build, next.level, next.order) : prev;
        },
        { replace: true },
      );
    },
    [setParams, trees],
  );

  const add = useCallback(
    (tree: number, talent: number) =>
      change((r) =>
        addBlock(trees, r.build, tree, talent, r.level)
          ? null
          : {
              build: addPoint(trees, r.build, tree, talent, r.level),
              level: r.level,
              // Append to the order. One starts only from an empty build: an older ?b=-only link has points
              // no order accounts for, and an order that can't replay to the build would never read back.
              order: nextOrder(r, tree, talent),
            },
      ),
    [change, trees],
  );

  const remove = useCallback(
    (tree: number, talent: number) =>
      change((r) =>
        removeBlock(trees, r.build, tree, talent)
          ? null
          : {
              build: removePoint(trees, r.build, tree, talent),
              level: r.level,
              // Drop this talent's last entry, then reorder so later points that
              // relied on it still replay legally.
              order: r.order !== null ? settleOrder(removeFromOrder(r.order, tree, talent), trees) : null,
            },
      ),
    [change, trees],
  );

  const setLevel = useCallback(
    (wanted: number) =>
      change((r) => ({
        build: r.build,
        level: Math.min(Math.max(Math.round(wanted), minimumLevel(r.build)), MAX_TALENT_LEVEL),
        order: r.order,
      })),
    [change],
  );

  const reset = useCallback(
    () =>
      change((r) => ({
        build: emptyBuild(trees),
        level: r.level,
        order: [],
      })),
    [change, trees],
  );

  const restore = useCallback((snapshot: TalentBuildSnapshot) => change(() => snapshot), [change]);

  return { build, level, minLevel: minimumLevel(build), brokenLink: broken, order, add, remove, setLevel, reset, restore };
}
