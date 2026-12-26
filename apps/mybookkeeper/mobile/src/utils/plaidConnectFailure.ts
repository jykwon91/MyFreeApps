import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import { isDemoRefusal } from "@mybookkeeper/api-client/utils/isDemoRefusal";
import { isPlaidNotConfigured } from "@mybookkeeper/api-client/utils/isPlaidNotConfigured";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../constants/bankConnections";

/** Why saving the new bank's accounts failed: the server's reason for a 422 (an account taken since), else a plain sentence. */
export function plaidConnectFailure(error: unknown): string {
  if (isPlaidNotConfigured(error)) return MSG.notConfigured;
  if (isDemoRefusal(error)) return MESSAGES.demo;
  return rejectedWriteDetail(error, MSG.connectFailed);
}
