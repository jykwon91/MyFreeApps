import type { SimDirection } from "./simDirection";
import type { SimMeasure } from "./simMeasure";

export interface SimComparison {
  measure: SimMeasure;
  outcome: SimDirection;
}
