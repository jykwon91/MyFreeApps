import type { GatheringCrafts } from "./gatheringCrafts";
import type { GatheringGuideBase } from "./gatheringGuideBase";
import type { GATHERING_KIND } from "./gatheringKind";
import type { GatheringNode } from "./gatheringNode";

/** A guide that gathers from nodes on the ground (Mining, Herbalism): what's orange or yellow at your skill, and where it spawns. */
export interface NodeGatheringGuide extends GatheringGuideBase {
  kind: typeof GATHERING_KIND.nodes;
  /** "Ore" / "Herb" — the full table's first column. */
  nodeLabel: string;
  /** Lowest skill first. */
  nodes: readonly GatheringNode[];
  crafts: GatheringCrafts | null;
  /** A link to this profession's gold-making guide (the Making gold page), when it has one. */
  goldHref?: string;
}
