/** A stored day ("2026-11-12") written out; formatted as UTC, so it is the same day in every time zone. */
export function formatUtcDay(day: string, options: { month: "short"; day: "numeric"; year?: "numeric" }, locale?: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { ...options, timeZone: "UTC" });
}
