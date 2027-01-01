const HOUR_MS = 3_600_000;

/** A time that many hours before the clock now: a test that runs long on a fake clock still sees the age it asked for. */
export function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * HOUR_MS).toISOString();
}
