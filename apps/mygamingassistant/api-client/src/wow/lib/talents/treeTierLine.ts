import { formatPoints } from "./formatPoints";
import { pointsAbove, pointsToOpen } from "./talentRules";
import type { TalentTree } from "../../types/talents/talentTree";

/** The first closed row and what opens it ("Row 4 opens at 15 points in Fire (3 more)"), or that every row is open. */
export function treeTierLine(tree: TalentTree, ranks: readonly number[]): string {
  const tiers = [...new Set(tree.talents.map((talent) => talent.tier))].sort((a, b) => a - b);
  for (const tier of tiers) {
    const missing = pointsToOpen(tier) - pointsAbove(tree, ranks, tier);
    if (missing > 0) return `Row ${tier + 1} opens at ${formatPoints(pointsToOpen(tier))} in ${tree.name} (${missing} more)`;
  }
  return "Every row is open";
}
