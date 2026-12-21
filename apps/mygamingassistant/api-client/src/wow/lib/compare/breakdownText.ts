import { COMPARE_COPY } from "../../data/compare/compareCopy";
import { formatStatAmount, isStatKey } from "../../data/statKeys";
import type { BreakdownLine, ScoreRow } from "../../scoring/scoreTypes";

/** A breakdown row's amount as the item shows it ("+5", "3%", DPS rounded to a tenth). */
export function breakdownAmountText(row: ScoreRow): string {
  if (isStatKey(row.key)) return formatStatAmount(row.key, row.amount);
  return String(Number(row.amount.toFixed(1)));
}

/** True when part of the row's amount went past the hit cap and didn't count. */
export function isOverHitCap(row: ScoreRow): boolean {
  return row.points !== null && row.countedAmount < row.amount;
}

/** One item's cell of a breakdown line in words: "—" without the stat, "12 (not scored)", or "12 = 3.0 pts". */
export function breakdownCellText(row: ScoreRow | null): string {
  if (row === null) return COMPARE_COPY.noValue;
  if (row.points === null) return `${breakdownAmountText(row)} ${COMPARE_COPY.notScored}`;
  return `${breakdownAmountText(row)} = ${COMPARE_COPY.cellPoints(row.points)}`;
}

/** The index of the item with the most points on a line, or null when it is a tie or fewer than two items score it. */
export function bestCellIndex(line: BreakdownLine): number | null {
  const scored = line.cells.flatMap((cell, index) => (cell?.points == null ? [] : [{ index, points: cell.points }]));
  if (scored.length < 2) return null;
  const top = Math.max(...scored.map((entry) => entry.points));
  const best = scored.filter((entry) => entry.points === top);
  return best.length === 1 ? best[0].index : null;
}
