import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { addBlock, removeBlock, totalSpent } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import type { LegacyData } from "@mygamingassistant/api-client/wow/types/legacy/legacyData";
import type { LegacyPlan } from "@mygamingassistant/api-client/wow/types/legacy/legacyPlan";
import { LEGACY_MESSAGES } from "../constants/wowLegacy";
import { TALENT_MESSAGES } from "../constants/wowTalents";
import type { LegacyPosition } from "../types/LegacyPosition";
import type { SpendBarPick } from "../types/SpendBarPick";

/** What the bar shows for the picked node: its rank, what stops a point going in or out, and the words its two buttons are read by. */
export function legacyBarPick(data: LegacyData, plan: LegacyPlan, { tree: treeIndex, node: nodeIndex }: LegacyPosition): SpendBarPick {
  const node = data.trees[treeIndex].nodes[nodeIndex];
  const rank = plan[treeIndex][nodeIndex];
  const name = node.comingLater ? LEGACY_COPY.details.comingLater : node.name;
  const left = data.cap - totalSpent(plan);
  const addStop = addBlock(data.trees, plan, data.cap, treeIndex, nodeIndex);
  const removeStop = removeBlock(data.trees, plan, data.cap, treeIndex, nodeIndex);
  return {
    icon: fileIcon(node.icon),
    name,
    rankLine: node.comingLater ? LEGACY_MESSAGES.comingLaterRank : TALENT_MESSAGES.rankLine(rank, node.maxRanks, left),
    // Every rank taken says so in the counter, and no points left in the line under the bar.
    addReason: rank >= node.maxRanks || left <= 0 ? null : addStop,
    removeReason: rank === 0 ? null : removeStop,
    canAdd: addStop === null,
    canRemove: removeStop === null,
    addLabel: TALENT_MESSAGES.addPointTo(name),
    removeLabel: TALENT_MESSAGES.removePointFrom(name),
  };
}
