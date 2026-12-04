import type { GatheringNode } from "./gatheringNode";
import type { NodeThresholds } from "./nodeThresholds";
import type { ObjectSpot } from "../recipeSources";

/** A guide's node joined to the generated data: its colour thresholds and where it spawns (most first). */
export interface ResolvedNode {
  node: GatheringNode;
  thresholds: NodeThresholds;
  spots: readonly ObjectSpot[];
}
