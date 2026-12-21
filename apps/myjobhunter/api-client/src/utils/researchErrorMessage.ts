import { rateLimitedMessage } from "./rateLimitedMessage";
import { researchFailureFixedMessage } from "./researchFailureFixedMessage";
import { researchRunFailure } from "./researchRunFailure";

/**
 * The set line for a failed research run, from the error itself: a spent daily cap, AI off or AI not
 * open to this user in the server's words, else the per-reason line (see researchFailureFixedMessage),
 * else null: show the server's reason then.
 */
export function researchErrorMessage(error: unknown): string | null {
  return rateLimitedMessage(error, "companyResearch") ?? researchFailureFixedMessage(researchRunFailure(error).reason);
}
