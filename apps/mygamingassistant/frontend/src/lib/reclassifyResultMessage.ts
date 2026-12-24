import type { ReclassifySourceResult } from "@/types/source";

/** The toast after reclassifying a source's pending lineups. */
export function reclassifyResultMessage(result: ReclassifySourceResult): string {
  if (result.total === 0) return "No pending lineups to reclassify for this source.";
  const unprocessed = result.total - result.reclassified - result.failed;
  const remainder = unprocessed > 0 ? ` (${unprocessed} still pending — run again)` : "";
  const failedNote = result.failed > 0 ? `, ${result.failed} failed` : "";
  return (
    `Reclassified ${result.reclassified} of ${result.total} pending ` +
    `lineup${result.total === 1 ? "" : "s"}${failedNote}${remainder}.`
  );
}
