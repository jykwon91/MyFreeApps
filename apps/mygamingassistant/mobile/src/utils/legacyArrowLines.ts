import { TALENT_CELL_PX } from "@mygamingassistant/api-client/wow/data/talents/talentGridLayout";
import { talentCellOffset } from "@mygamingassistant/api-client/wow/lib/talents/talentArrows";
import { legacyEdgeLines } from "@mygamingassistant/api-client/wow/lib/legacy/legacyNodeLabels";
import type { LegacyTree } from "@mygamingassistant/api-client/wow/types/legacy/legacyTree";
import type { TreeArrowLine } from "../types/TreeArrowLine";

const HALF = TALENT_CELL_PX / 2;

function centre(col: number, row: number): string {
  const { left, top } = talentCellOffset(row, col);
  return `${left + HALF},${top + HALF}`;
}

/** A Legacy tree's links as lines between cell centres, dashed where they lead to a placeholder; the game's links aren't enforced, so none is "met". */
export function legacyArrowLines(tree: LegacyTree): TreeArrowLine[] {
  return legacyEdgeLines(tree).map(({ from, to, dashed }) => ({
    key: `${from.col}-${from.row}-${to.col}-${to.row}`,
    line: `${centre(from.col, from.row)} ${centre(to.col, to.row)}`,
    head: null,
    isMet: false,
    isDashed: dashed,
  }));
}
