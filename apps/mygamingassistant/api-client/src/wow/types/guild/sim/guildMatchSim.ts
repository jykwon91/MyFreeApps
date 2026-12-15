import type { SimAssumedEffect } from "./simAssumedEffect";
import type { SimMetric } from "./simMetric";
import type { SimNotComparedCraft } from "./simNotComparedCraft";
import type { SimNotCounted } from "./simNotCounted";
import type { SimResistanceChange } from "./simResistanceChange";
import type { SimVerdict } from "./simVerdict";

/** What the fight simulation says about a match. */
export interface GuildMatchSim {
  verdict: SimVerdict;
  metrics: SimMetric[];
  notCounted: SimNotCounted;
  computedAt: string;
  /** Worn effects every number for the member takes something for granted about. */
  wornAssumed: SimAssumedEffect[];
  /** What every number for the member takes for granted about the member themselves (no talents spent). */
  memberAssumptions: string[];
  /** Crafts for this slot the sim can't run, so none of the card's options was compared with them. */
  notCompared: SimNotComparedCraft[];
  /** In a resistance fight: the member's resistance before and after. */
  resistance: SimResistanceChange | null;
}
