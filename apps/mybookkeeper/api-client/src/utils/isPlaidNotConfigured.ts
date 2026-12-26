import { PLAID_NOT_CONFIGURED_STATUS } from "../constants/plaidNotConfigured";
import { httpStatus } from "./httpStatus";

/** Whether a Plaid request failed because this server has no Plaid keys, so trying again can't help. */
export function isPlaidNotConfigured(error: unknown): boolean {
  return httpStatus(error) === PLAID_NOT_CONFIGURED_STATUS;
}
