import { LEGACY_COPY } from "../../data/legacy/legacyCopy";
import { talentCellValue } from "../talents/talentCellLabel";
import type { LegacyEdgeLine } from "../../types/legacy/legacyEdgeLine";
import type { LegacyNode } from "../../types/legacy/legacyNode";
import type { LegacyNodeState } from "../../types/legacy/legacyNodeState";
import type { LegacyTree } from "../../types/legacy/legacyTree";
import type { SpendCellValue } from "../../types/shared/spendCellValue";

/** One rule for a node's state, for its look and its spoken name: `open` is whether its gate is met. */
export function legacyNodeState(node: LegacyNode, rank: number, open: boolean): LegacyNodeState {
  if (node.comingLater) return "coming later";
  if (!open) return "locked";
  if (rank >= node.maxRanks) return "maxed";
  return rank > 0 ? "partly spent" : "open";
}

/** A node's spoken name: its name (a placeholder's is "Unknown" in the files) and state. The rank is the value's. */
export function legacyNodeLabel(node: LegacyNode, state: LegacyNodeState): string {
  return `${node.comingLater ? LEGACY_COPY.details.comingLater : node.name}, ${state}`;
}

/** A node's rank for the slider value; a placeholder has none to say. */
export function legacyNodeValue(node: LegacyNode, rank: number): SpendCellValue {
  if (node.comingLater) return { min: 0, max: 0, now: 0, text: "ranks not known yet" };
  return { min: 0, max: node.maxRanks, now: rank, text: talentCellValue(rank, node.maxRanks).text };
}

/** The tree's links as lines between grid cells; a link naming a node the tree lacks is left out. */
export function legacyEdgeLines(tree: LegacyTree): LegacyEdgeLine[] {
  const byId = new Map(tree.nodes.map((node) => [node.id, node]));
  return tree.edges.flatMap(([from, to]) => {
    const a = byId.get(from);
    const b = byId.get(to);
    return a && b ? [{ from: { col: a.col, row: a.row }, to: { col: b.col, row: b.row }, dashed: b.comingLater }] : [];
  });
}
