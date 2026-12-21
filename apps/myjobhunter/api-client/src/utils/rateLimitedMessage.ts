import { httpStatus } from "@platform/core/utils/httpStatus";
import { aiQuotaMessage } from "./aiQuotaMessage";
import { RATE_LIMITED_MESSAGES } from "../constants/rateLimitedMessages";
import type { RateLimitedAction } from "../types/rate-limited-action";

/**
 * The message for a 429 on `action`, or null when the error is anything else. A daily AI cap says so
 * in the server's words (with the reset time); a short-window limit gets the plain per-action line.
 */
export function rateLimitedMessage(error: unknown, action: RateLimitedAction): string | null {
  if (httpStatus(error) !== 429) return null;
  return aiQuotaMessage(error) ?? RATE_LIMITED_MESSAGES[action];
}
