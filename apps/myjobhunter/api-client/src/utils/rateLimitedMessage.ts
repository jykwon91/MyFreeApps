import { httpStatus } from "@platform/core/utils/httpStatus";
import { aiRefusalMessage } from "./aiRefusalMessage";
import { RATE_LIMITED_MESSAGES } from "../constants/rateLimitedMessages";
import type { RateLimitedAction } from "../types/rate-limited-action";

/**
 * The message for a refused paid AI action, or null when the error is anything else. A daily cap, AI
 * switched off or AI not open to the user says so in the server's words (a cap names its reset time);
 * a short-window 429 gets the plain per-action line.
 */
export function rateLimitedMessage(error: unknown, action: RateLimitedAction): string | null {
  const refusal = aiRefusalMessage(error);
  if (refusal) return refusal;
  return httpStatus(error) === 429 ? RATE_LIMITED_MESSAGES[action] : null;
}
