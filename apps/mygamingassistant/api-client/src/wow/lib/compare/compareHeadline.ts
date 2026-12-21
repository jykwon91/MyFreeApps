import { COMPARE_COPY } from "../../data/compare/compareCopy";
import type { CompareResult } from "../../scoring/scoreTypes";

/** "Lionheart Helm is the better pick", or "It's a tie". */
export function compareHeadline(result: Pick<CompareResult, "winner">): string {
  return result.winner ? COMPARE_COPY.winnerHeadline(result.winner.name) : COMPARE_COPY.tie;
}
