import type { BreakEvenState } from "../../types/support/break-even-state";
import type { BreakEvenTone } from "../../types/support/break-even-tone";

const HALFWAY_PCT = 50;

/** Pure derivation of the break-even state from raw cent amounts. */
export function deriveBreakEven(donationsCents: number, costsCents: number): BreakEvenState {
  const pct = costsCents > 0 ? (donationsCents / costsCents) * 100 : 0;
  const goalMet = costsCents > 0 && donationsCents >= costsCents;
  const noDonations = donationsCents === 0;

  let tone: BreakEvenTone = "warning";
  if (goalMet) tone = "success";
  else if (pct >= HALFWAY_PCT) tone = "primary";

  return { pct, tone, goalMet, noDonations };
}

/** Short, human status line shown under the progress bar. */
export function breakEvenStatusLine(state: BreakEvenState): string {
  if (state.goalMet) return "You've covered this month's costs — thank you.";
  if (state.noDonations) return "No donations yet this month — be the first.";
  return `${Math.round(state.pct)}% of this month's costs covered.`;
}
