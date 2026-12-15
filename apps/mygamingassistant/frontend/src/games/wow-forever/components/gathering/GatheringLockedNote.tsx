import type { GatheringZoneNode } from "@mygamingassistant/api-client/wow/types/gathering/gatheringZoneNode";

/** " (150)" after a herb or ore you can gather; " (needs 150)" in red after one your skill is too low for. */
export default function GatheringLockedNote({ node }: { node: Pick<GatheringZoneNode, "requires" | "needs"> }) {
  if (node.needs === null) return <span className="text-muted-foreground"> ({node.requires})</span>;
  return <span className="text-red-600 dark:text-red-400"> (needs {node.needs})</span>;
}
