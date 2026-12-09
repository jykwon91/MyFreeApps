const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };

/** "9 Dec 2026": the day lists were packed or changed, written the same on the download card and in game. */
export function packedDayText(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString("en-GB", DAY);
}
