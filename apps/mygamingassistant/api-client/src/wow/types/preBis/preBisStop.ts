import type { PreBisSpot } from "./preBisWay";

/** One thing to do at one place on the route. */
export interface PreBisStop {
  key: string;
  spot: PreBisSpot;
  label: string;
  /** It's on the other continent from where you are by then: take a boat or zeppelin. */
  crossesSea?: boolean;
}
