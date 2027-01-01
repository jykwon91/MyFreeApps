/**
 * Seconds to wait from a Retry-After header: whole seconds, or an HTTP date (rounded up, never below 0 once
 * past). Null when it's missing or unreadable.
 */
export function retryAfterSeconds(value: string | null | undefined, now: number = Date.now()): number | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  // An HTTP date names its day and month ("Mon, 28 Dec 2026 12:00:00 GMT"); Date.parse alone would read "-5" as a year.
  if (!/[a-z]/i.test(trimmed)) return null;
  const at = Date.parse(trimmed);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.ceil((at - now) / 1000));
}
