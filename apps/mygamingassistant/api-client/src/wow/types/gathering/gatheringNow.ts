import type { ColoredNode } from "./coloredNode";
import type { ResolvedNode } from "./resolvedNode";

/** "What can I gather right now?": the orange / yellow nodes at your skill, and the next common one to unlock. */
export interface GatheringNow {
  now: readonly ColoredNode[];
  next: ResolvedNode | null;
}
