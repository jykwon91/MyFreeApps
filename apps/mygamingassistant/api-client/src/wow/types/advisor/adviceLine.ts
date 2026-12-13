import type { AdviceRef } from "./adviceRef";
import type { PreBisSpot } from "../preBis/preBisWay";

/** One step or list entry: words, the things they name, and where to go. */
export interface AdviceLine {
  text: string;
  refs?: readonly AdviceRef[];
  /** Shown as a World Map link; null = the data doesn't place it. */
  spot?: PreBisSpot | null;
}
