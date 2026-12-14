import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { talentBlockMessage } from "@mygamingassistant/api-client/wow/lib/talents/talentBlockMessage";
import { addBlock, pointsForLevel, removeBlock, totalPoints } from "@mygamingassistant/api-client/wow/lib/talents/talentRules";
import type { TalentBuild } from "@mygamingassistant/api-client/wow/types/talents/talentBuild";
import type { TalentPosition } from "@mygamingassistant/api-client/wow/types/talents/talentPosition";
import type { TalentTree } from "@mygamingassistant/api-client/wow/types/talents/talentTree";
import { TALENT_MESSAGES } from "../constants/wowTalents";
import type { SpendBarPick } from "../types/SpendBarPick";

/** What the bar shows for the picked talent: its rank, what stops a point going in or out, and the words its two buttons are read by. */
export function talentBarPick(trees: readonly TalentTree[], build: TalentBuild, level: number, { tree: treeIndex, talent: talentIndex }: TalentPosition): SpendBarPick {
  const tree = trees[treeIndex];
  const talent = tree.talents[talentIndex];
  const addStop = addBlock(trees, build, treeIndex, talentIndex, level);
  const removeStop = removeBlock(trees, build, treeIndex, talentIndex);
  return {
    icon: fileIcon(talent.icon),
    name: talent.name,
    rankLine: TALENT_MESSAGES.rankLine(build[treeIndex][talentIndex], talent.ranks.length, pointsForLevel(level) - totalPoints(build)),
    // Every rank taken says so in the counter, and no points left in the line under the bar.
    addReason: addStop && addStop.kind !== "maxed" && addStop.kind !== "no-points" ? talentBlockMessage(addStop, tree) : null,
    removeReason: removeStop && removeStop.kind !== "empty" ? talentBlockMessage(removeStop, tree) : null,
    canAdd: addStop === null,
    canRemove: removeStop === null,
    addLabel: TALENT_MESSAGES.addPointTo(talent.name),
    removeLabel: TALENT_MESSAGES.removePointFrom(talent.name),
  };
}
