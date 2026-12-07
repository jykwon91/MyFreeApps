/** "Dec 4, 4:43 PM", with the year when it isn't this year's: when a sheet was saved, in the phone's language and time zone. */
export function formatSavedTime(ms: number, now: number = Date.now()): string {
  const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear();
  return new Date(ms).toLocaleString(undefined, {
    year: sameYear ? undefined : "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
