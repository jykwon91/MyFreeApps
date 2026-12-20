import type { LegacyGridSize } from "../../types/legacy/legacyGridSize";
import type { LegacyTree } from "../../types/legacy/legacyTree";

/** The columns and rows the three trees share: one more than the furthest node's place, so every tree draws on the same grid. */
export function legacyGridSize(trees: readonly LegacyTree[]): LegacyGridSize {
  const nodes = trees.flatMap((tree) => tree.nodes);
  return {
    cols: Math.max(...nodes.map((node) => node.col)) + 1,
    rows: Math.max(...nodes.map((node) => node.row)) + 1,
  };
}
