import type { MiningFile } from "./miningFile";
import type { ResolvedNode } from "./resolvedNode";
import type { ZonedData } from "./zonedData";

/** What a node guide loads: its nodes joined to the spawn data, Forever's zones, and its crafts file (if any). */
export interface GatheringData extends ZonedData {
  nodes: readonly ResolvedNode[];
  crafts: MiningFile | null;
}
