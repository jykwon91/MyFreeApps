import { SUGGESTION_MAX_LENGTH } from "../../data/featureRequests/suggestCopy";
import type { TurnstileTokenState } from "../../types/turnstileTokenState";

const MS_PER_SECOND = 1000;

/** The human check hasn't handed over a token yet, so a send would be refused. */
export function isWaitingForHumanCheck(turnstile: TurnstileTokenState, submitting: boolean): boolean {
  return turnstile.needsToken && turnstile.token === "" && !submitting;
}

/** The per-address limit is still in force at `now` (ms epoch). */
export function isRateLimited(blockedUntil: number | null, now: number): boolean {
  return blockedUntil !== null && blockedUntil > now;
}

/** Whole seconds until the limit lifts, or null when the server didn't say when. */
export function secondsUntilUnblocked(blockedUntil: number | null, now: number): number | null {
  return blockedUntil === null ? null : Math.ceil((blockedUntil - now) / MS_PER_SECOND);
}

/** "812 / 1000" — how much of a box's limit is used (the idea box's, unless `max` says otherwise). */
export function suggestionCounterLabel(length: number, max: number = SUGGESTION_MAX_LENGTH): string {
  return `${length} / ${max}`;
}
