import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { breakdownAmountText, isOverHitCap } from "@mygamingassistant/api-client/wow/lib/compare/breakdownText";
import type { ScoreRow } from "@mygamingassistant/api-client/wow/scoring/scoreTypes";

export default function BreakdownCell({ row }: { row: ScoreRow | null }) {
  if (row === null) {
    return <td className="p-2 text-muted-foreground">—</td>;
  }
  if (row.points === null) {
    return (
      <td className="p-2">
        {breakdownAmountText(row)} <span className="text-xs text-muted-foreground">{COMPARE_COPY.notScored}</span>
      </td>
    );
  }
  return (
    <td className="p-2">
      {breakdownAmountText(row)} <span className="text-xs text-muted-foreground">= {COMPARE_COPY.cellPoints(row.points)}</span>
      {isOverHitCap(row) ? <span className="block text-xs text-orange-700 dark:text-orange-300">{COMPARE_COPY.overHitCap}</span> : null}
    </td>
  );
}
