import { formatPoints } from "./formatPoints";
import { treePoints } from "./talentRules";
import type { TalentBuild } from "../../types/talents/talentBuild";
import type { TalentTree } from "../../types/talents/talentTree";
import type { TreeSplitLabel } from "../../types/talents/treeSplitLabel";

/** Each tree's points, in the class's tree order, as shown and as spoken. */
export function treeSplitLabels(trees: readonly TalentTree[], build: TalentBuild): TreeSplitLabel[] {
  return trees.map((tree, i) => ({
    shown: `${tree.name} ${treePoints(build, i)}`,
    spoken: `${tree.name}, ${formatPoints(treePoints(build, i))}`,
  }));
}
