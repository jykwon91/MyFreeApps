// date, time, an optional fraction, an optional zone (Z or ±hh:mm)
const ISO_TIMESTAMP = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;
const MILLISECOND_DIGITS = 3;

/**
 * Milliseconds since the epoch for the server's ISO timestamps, NaN when it
 * isn't one. Python sends microseconds ("…:05.123456+00:00"), which Hermes on
 * the phone may not parse, so the fraction is cut to milliseconds first; no
 * zone is read as UTC.
 */
export function parseTimestamp(value: string): number {
  const match = ISO_TIMESTAMP.exec(value.trim());
  if (match === null) return Number.NaN;
  const [, dateTime, fraction, zone] = match;
  const millis = fraction === undefined ? "" : fraction.slice(0, MILLISECOND_DIGITS + 1);
  return Date.parse(`${dateTime}${millis}${zone ?? "Z"}`);
}
