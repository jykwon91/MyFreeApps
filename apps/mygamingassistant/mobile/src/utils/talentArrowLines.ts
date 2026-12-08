import { talentArrows } from "@mygamingassistant/api-client/wow/lib/talents/talentArrows";
import type { TalentTree } from "@mygamingassistant/api-client/wow/types/talents/talentTree";
import type { TreeArrowLine } from "../types/TreeArrowLine";

/** A tree's prerequisite arrows as lines to draw, each met once the talent it comes from has the ranks the other needs. */
export function talentArrowLines(tree: TalentTree, ranks: readonly number[]): TreeArrowLine[] {
  return talentArrows(tree).map((arrow) => {
    const needed = tree.talents[arrow.to].prereqs.find((prereq) => prereq.talentIndex === arrow.from)?.rank ?? 0;
    return { key: `${arrow.from}-${arrow.to}`, line: arrow.line, head: arrow.head, isMet: ranks[arrow.from] >= needed };
  });
}
