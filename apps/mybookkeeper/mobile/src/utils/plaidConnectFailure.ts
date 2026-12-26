import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { isDemoRefusal } from "@mybookkeeper/api-client/utils/isDemoRefusal";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../constants/bankConnections";

const SERVICE_UNAVAILABLE = 503;

/** Why saving the new bank's accounts failed: the server's reason for a 422 (an account taken since), else a plain sentence. */
export function plaidConnectFailure(error: unknown): string {
  if (httpStatus(error) === SERVICE_UNAVAILABLE) return MSG.notConfigured;
  if (isDemoRefusal(error)) return MESSAGES.demo;
  return rejectedWriteDetail(error, MSG.connectFailed);
}
