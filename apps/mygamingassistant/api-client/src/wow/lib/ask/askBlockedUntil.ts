import { ASK_LIMITS } from "../../data/ask/askLimits";
import { ASK_FAILURE } from "../../data/ask/askFailureKinds";
import type { AskFailure } from "../../types/ask/askFailure";

/**
 * When the server said no questions until, or null when this failure holds none back: a Retry-After, or for the daily cap
 * (which names UTC midnight, or nothing) that time or an hour from now.
 */
export function askBlockedUntil(failure: AskFailure): number | null {
  if (failure.retryAfterSeconds !== null) return failure.at + Math.min(failure.retryAfterSeconds * ASK_LIMITS.msPerSecond, ASK_LIMITS.maxHoldBackMs);
  return failure.kind === ASK_FAILURE.dailyLimit ? failure.at + ASK_LIMITS.dailyCapFallbackMs : null;
}
