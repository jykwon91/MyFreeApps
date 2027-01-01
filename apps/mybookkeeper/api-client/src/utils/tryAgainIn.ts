const SECONDS_PER_MINUTE = 60;

/** "Try again in about N minutes." for a wait in seconds, rounded up; under a minute, "in a minute"; unknown, "later". */
export function tryAgainIn(retryAfterSeconds: number | null): string {
  if (retryAfterSeconds === null) return "Try again later.";
  const minutes = Math.ceil(retryAfterSeconds / SECONDS_PER_MINUTE);
  return minutes <= 1 ? "Try again in a minute." : `Try again in about ${minutes} minutes.`;
}
