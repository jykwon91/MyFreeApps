import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { isDemoRefusal } from "@mybookkeeper/api-client/utils/isDemoRefusal";
import { isPlaidInvestmentsUnavailable } from "@mybookkeeper/api-client/utils/isPlaidInvestmentsUnavailable";
import { isPlaidNotConfigured } from "@mybookkeeper/api-client/utils/isPlaidNotConfigured";
import { isRateLimited } from "@platform/core/utils/isRateLimited";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { PLAID_CONNECT_FAILURE_MESSAGES as FAILURE } from "@mybookkeeper/api-client/constants/plaidConnectFailure";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../constants/bankConnections";

/** Why the server gave no Link token, in the person's words. Plaid's own codes stay in the server's log. */
export function plaidLinkStartFailure(error: unknown): string {
  if (isPlaidInvestmentsUnavailable(error)) return MSG.investmentsNotEnabled;
  if (isPlaidNotConfigured(error)) return MSG.notConfigured;
  if (isDemoRefusal(error)) return FAILURE.demo;
  if (isNotFound(error)) return MESSAGES.connectionGone;
  if (isRateLimited(error)) return MSG.tooManyAttempts;
  return MSG.startFailed;
}
