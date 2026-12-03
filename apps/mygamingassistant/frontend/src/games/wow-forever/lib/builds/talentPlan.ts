import { MIN_TALENT_LEVEL } from "@/games/wow-forever/data/talents/talentConfig";
import { findTalentByName } from "@/games/wow-forever/lib/builds/talentPosition";
import { addBlock, emptyBuild } from "@/games/wow-forever/lib/talents/talentRules";
import type { TalentBuildPreset } from "@/games/wow-forever/types/builds/talentBuildPreset";
import type { TalentPlan } from "@/games/wow-forever/types/builds/talentPlan";
import type { TalentPlanPoint } from "@/games/wow-forever/types/builds/talentPlanPoint";
import type { TalentOrderEntry } from "@/games/wow-forever/types/talents/talentOrderEntry";
import type { TalentTree } from "@/games/wow-forever/types/talents/talentTree";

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
    const maxRank = trees[at.tree].talents[at.talent].ranks.length;
    for (let n = 0; n < count; n++) {
      const level = MIN_TALENT_LEVEL + order.length;
      if (addBlock(trees, build, at.tree, at.talent, level) !== null) return null;
      build[at.tree][at.talent]++;
      order.push([at.tree, at.talent]);
      points.push({ level, ...at, name, rank: build[at.tree][at.talent], maxRank });
    }
  }
  return { build, order, points };
}
