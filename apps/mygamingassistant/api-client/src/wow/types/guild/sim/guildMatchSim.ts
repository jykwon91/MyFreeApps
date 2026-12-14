import type { SimMetric } from "./simMetric";
import type { SimNotCounted } from "./simNotCounted";
import type { SimVerdict } from "./simVerdict";

/** What the fight simulation says about a match. */
export interface GuildMatchSim {
  verdict: SimVerdict;
  metrics: SimMetric[];
  notCounted: SimNotCounted;
  computedAt: string;
}
