import { DEMO_WORKSPACE_REFUSED } from "@mybookkeeper/api-client/constants/demoRefusal";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { forbiddenMessage } from "@mybookkeeper/api-client/utils/forbiddenMessage";
import { isRateLimited } from "@platform/core/utils/isRateLimited";
import { unsureRepeatableMessage } from "@platform/core/utils/unsureRepeatableMessage";
import { writeOutcome } from "@platform/core/utils/writeOutcome";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../constants/bankConnections";
import type { PlaidWriteFailure } from "../types/PlaidWriteFailure";

/**
 * Why "Disconnect" didn't go through. A 404 means the connection is already gone, which is what was asked for;
 * a lost answer may have disconnected it, so it says so rather than "your bank still has access". Disconnecting
 * again is safe either way.
 */
export function plaidDisconnectFailure(error: unknown): PlaidWriteFailure {
  if (writeOutcome(error) === "unknown") return { message: unsureRepeatableMessage("that bank was disconnected"), isGone: false };
  const status = httpStatus(error);
  if (status === 404) return { message: MESSAGES.alreadyDisconnected, isGone: true };
  if (status === 403) return { message: forbiddenMessage(error, { demo: DEMO_WORKSPACE_REFUSED, viewOnly: MESSAGES.disconnectViewOnly }), isGone: false };
  if (isRateLimited(error)) return { message: MSG.tooManyAttempts, isGone: false };
  return { message: MSG.disconnectFailed, isGone: false };
}
