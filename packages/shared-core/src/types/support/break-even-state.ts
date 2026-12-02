import type { BreakEvenTone } from "./break-even-tone";

export interface BreakEvenState {
  /** Donations as a percentage of costs (0–∞; the bar clamps the visual to 100). */
  pct: number;
  tone: BreakEvenTone;
  goalMet: boolean;
  noDonations: boolean;
}
