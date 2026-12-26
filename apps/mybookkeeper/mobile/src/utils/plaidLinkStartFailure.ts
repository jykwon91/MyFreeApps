import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { isDemoRefusal } from "@mybookkeeper/api-client/utils/isDemoRefusal";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../constants/bankConnections";

const SERVICE_UNAVAILABLE = 503;

/** Why the server gave no Link token, in the person's words. Plaid's own codes stay in the server's log. */
export function plaidLinkStartFailure(error: unknown): string {
  if (httpStatus(error) === SERVICE_UNAVAILABLE) return MSG.notConfigured;
  if (isDemoRefusal(error)) return MESSAGES.demo;
  if (isNotFound(error)) return MESSAGES.connectionGone;
  return MSG.startFailed;
}
