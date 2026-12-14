/**
 * A calendar day ("2026-12-21") such as "Dec 21, 2026", in the reader's locale. Built from its parts:
 * `new Date("2026-12-21")` is UTC midnight, which is the day before west of Greenwich.
 */
export function formatCalendarDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
