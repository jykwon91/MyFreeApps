import type { SpendCellValue } from "../../types/shared/spendCellValue";
import type { Talent } from "../../types/talents/talent";
import type { TalentCellLabelOptions } from "../../types/talents/talentCellLabelOptions";
import type { TalentCellState } from "../../types/talents/talentCellState";

/**
 * A talent cell's spoken name: the talent and its state in words ("Ignite, not open yet"; the reason a point can't go in is
 * the screen's to say). No rank (it is the value's), and none of "/", "?", "+" or arrows, which a screen reader reads out.
 */
export function talentCellLabel(talent: Talent, state: TalentCellState, options: TalentCellLabelOptions): string {
  const parts = [talent.name];
  if (state === "maxed") parts.push("all ranks taken");
  if (state === "locked") parts.push("not open yet");
  if (options.compare) parts.push(talent.newInForever ? "new in Forever" : "changed in Forever");
  if (options.picked) parts.push("picked");
  return parts.join(", ");
}

/** A talent cell's rank, for the slider value: "rank 2 of 5". */
export function talentCellValue(rank: number, max: number): SpendCellValue {
  return { min: 0, max, now: rank, text: `rank ${rank} of ${max}` };
}
