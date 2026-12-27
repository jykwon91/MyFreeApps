import { DEMO_WORKSPACE_REFUSED } from "@mybookkeeper/api-client/constants/demoRefusal";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { forbiddenMessage } from "@mybookkeeper/api-client/utils/forbiddenMessage";
import { isRateLimited } from "@platform/core/utils/isRateLimited";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../constants/bankConnections";
import type { PlaidWriteFailure } from "../types/PlaidWriteFailure";

const CONFLICT = 409;
const NOT_FOUND = 404;
const FORBIDDEN = 403;

/**
 * Why "Sync now" didn't run, in the person's words. A 409 is the bank wanting a sign-in again (the server has
 * marked the connection), which Reconnect fixes; Plaid's own error codes stay in the server's log, which
 * records them for every refusal. A sync is safe to send again, so no failure here says to check first.
 */
export function plaidSyncFailure(error: unknown): PlaidWriteFailure {
  const status = httpStatus(error);
  if (status === CONFLICT) return { message: MSG.needsSignIn, isGone: false };
  if (isRateLimited(error)) return { message: MSG.tooManyAttempts, isGone: false };
  if (status === NOT_FOUND) return { message: MESSAGES.connectionGone, isGone: true };
  if (status === FORBIDDEN) return { message: forbiddenMessage(error, { demo: DEMO_WORKSPACE_REFUSED, viewOnly: MESSAGES.syncViewOnly }), isGone: false };
  return { message: MSG.syncFailed, isGone: false };
}
