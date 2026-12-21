import { MIN_TALENT_LEVEL } from "../../data/talents/talentConfig";
import { findTalentByName } from "./talentPosition";
import { addBlock, emptyBuild } from "../talents/talentRules";
import type { TalentBuildPreset } from "../../types/builds/talentBuildPreset";
import type { TalentPlan } from "../../types/builds/talentPlan";
import type { TalentPlanPoint } from "../../types/builds/talentPlanPoint";
import type { TalentOrderEntry } from "../../types/talents/talentOrderEntry";
import type { TalentTree } from "../../types/talents/talentTree";

/**
 * Spend a preset's points one level at a time against the class's trees. Null
 * when a name is gone or a point can't be spent at its turn — a tree change
 * must never show a build nobody can make.
 */
export function talentPlan(preset: TalentBuildPreset, trees: readonly TalentTree[]): TalentPlan | null {
  const build = emptyBuild(trees) as number[][];
  const order: TalentOrderEntry[] = [];
  const points: TalentPlanPoint[] = [];
  for (const [name, count] of preset.steps) {
    const at = findTalentByName(trees, name);
    if (!at) return null;
    const talent = trees[at.tree].talents[at.talent];
    const maxRank = talent.ranks.length;
    for (let n = 0; n < count; n++) {
      const level = MIN_TALENT_LEVEL + order.length;
      if (addBlock(trees, build, at.tree, at.talent, level) !== null) return null;
      build[at.tree][at.talent]++;
      order.push([at.tree, at.talent]);
      points.push({ level, ...at, name, icon: talent.icon, rank: build[at.tree][at.talent], maxRank });
    }
  }
  return { build, order, points };
}
