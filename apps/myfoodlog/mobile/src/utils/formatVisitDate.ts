/** "Dec 30, 2026, 6:00 PM" in the zone the visit happened in; the phone's own zone if the name isn't one it knows. */
export function formatVisitDate(visitedAt: string, timeZone: string): string {
  const moment = new Date(visitedAt);
  if (Number.isNaN(moment.getTime())) return "";
  const options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" };
  try {
    return moment.toLocaleString(undefined, { ...options, timeZone });
  } catch {
    return moment.toLocaleString(undefined, options);
  }
}
