import { MIN_TALENT_LEVEL } from "../../data/talents/talentConfig";
import type { TalentOrderEntry } from "../../types/talents/talentOrderEntry";
import type { TalentOrderRow } from "../../types/talents/talentOrderRow";
import type { TalentTree } from "../../types/talents/talentTree";

/** The spend order as lines "Level N: Tree - Talent": the first point is spent at the lowest level and each later one a level on. Pure. */
export function talentOrderRows(order: readonly TalentOrderEntry[], trees: readonly TalentTree[]): TalentOrderRow[] {
  return order.map(([tree, talent], index) => {
    const treeData = trees[tree];
    const talentData = treeData?.talents[talent];
    return {
      index,
      level: MIN_TALENT_LEVEL + index,
      treeName: treeData?.name ?? "",
      talentName: talentData?.name ?? "?",
      icon: talentData?.icon ?? 0,
      isLast: index === order.length - 1,
    };
  });
}
