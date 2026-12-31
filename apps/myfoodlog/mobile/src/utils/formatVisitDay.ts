/** "Dec 30, 2026": the day, in the phone's own zone, for a result that doesn't carry the zone the visit happened in. */
export function formatVisitDay(visitedAt: string): string {
  const moment = new Date(visitedAt);
  if (Number.isNaN(moment.getTime())) return "";
  return moment.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
