import { RECIPE_RATE_LIMITED_STATUS, RECIPE_RATE_MAX_WAIT_SECONDS, RECIPE_RATE_WINDOW_SECONDS, RECIPE_SEARCH_COPY } from "../../data/guild/recipeSearchConfig";
import { formatCount } from "../character/formatCount";
import { statusOf } from "../queryErrorStatus";

const SECONDS_PER_MINUTE = 60;

/** How long a failed search says to wait, in seconds, or null when it isn't a 429. No (or a negative) Retry-After means the limit's own window; the wait is at least a second and capped. */
export function recipeSearchWaitSeconds(error: unknown): number | null {
  if (statusOf(error) !== RECIPE_RATE_LIMITED_STATUS) return null;
  const named = (error as { retryAfterSeconds?: unknown }).retryAfterSeconds;
  const seconds = typeof named === "number" && Number.isFinite(named) && named >= 0 ? named : RECIPE_RATE_WINDOW_SECONDS;
  // "Retry-After: 0" still holds for a second, so a limit that has already cleared isn't searched again in a tight loop.
  return Math.min(Math.max(Math.ceil(seconds), 1), RECIPE_RATE_MAX_WAIT_SECONDS);
}

/** "42 seconds", "1 second", "3 minutes": the wait in words (whole minutes from a minute up, rounded up). */
export function recipeSearchWaitText(msLeft: number): string {
  const seconds = Math.max(1, Math.ceil(msLeft / 1000));
  if (seconds <= SECONDS_PER_MINUTE) return formatCount(seconds, "second", "seconds");
  return formatCount(Math.ceil(seconds / SECONDS_PER_MINUTE), "minute", "minutes");
}

/** What the search says while it is held back. */
export function recipeSearchWaitMessage(msLeft: number): string {
  return RECIPE_SEARCH_COPY.held(recipeSearchWaitText(msLeft));
}
