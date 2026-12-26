import { PLAID_INVESTMENTS_UNAVAILABLE_DETAIL } from "../constants/plaidNotConfigured";
import { errorDetail } from "./errorDetail";
import { isPlaidNotConfigured } from "./isPlaidNotConfigured";

/** Whether Add investments was refused because this server's Plaid account lacks investments, not because Plaid isn't set up. */
export function isPlaidInvestmentsUnavailable(error: unknown): boolean {
  return isPlaidNotConfigured(error) && errorDetail(error) === PLAID_INVESTMENTS_UNAVAILABLE_DETAIL;
}
