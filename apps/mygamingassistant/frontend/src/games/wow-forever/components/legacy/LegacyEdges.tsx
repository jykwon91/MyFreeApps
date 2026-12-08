import { legacyEdgeLines } from "@mygamingassistant/api-client/wow/lib/legacy/legacyNodeLabels";
import type { LegacyTree } from "@mygamingassistant/api-client/wow/types/legacy/legacyTree";

interface LegacyEdgesProps {
  tree: LegacyTree;
  cols: number;
  rows: number;
}

/** The game's links between nodes, drawn from cell centre to cell centre under the node buttons. */
export default function LegacyEdges({ tree, cols, rows }: LegacyEdgesProps) {
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full text-muted-foreground"
      viewBox={`0 0 ${cols} ${rows}`}
      preserveAspectRatio="none"
    >
      {legacyEdgeLines(tree).map(({ from, to, dashed }) => (
        <line
          key={`${from.col}-${from.row}-${to.col}-${to.row}`}
          data-testid="legacy-edge"
          x1={from.col + 0.5}
          y1={from.row + 0.5}
          x2={to.col + 0.5}
          y2={to.row + 0.5}
          stroke="currentColor"
          strokeWidth={2}
          strokeDasharray={dashed ? "4 4" : undefined}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
