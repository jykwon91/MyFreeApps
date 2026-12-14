import type { SimComparison } from "./simComparison";
import type { SimDirection } from "./simDirection";
import type { SimMetricId } from "./simMetricId";

export interface SimMetric {
  id: SimMetricId;
  outcome: SimDirection;
  /** Share of the member's own number, positive when better; null when that number is 0. */
  gain: number | null;
  /** Survival compares deaths and damage taken; the others one number. */
  comparisons: SimComparison[];
}
