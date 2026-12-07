/** "Dec 4, 4:43 PM": when a sheet was saved, in the phone's own language and time zone. */
export function formatSavedTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
