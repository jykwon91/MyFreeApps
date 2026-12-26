import { isRateLimited } from "@platform/core/utils/isRateLimited";
import { PLAID_CONNECT_FAILURE_MESSAGES as FAILURE } from "../constants/plaidConnectFailure";
import { PLAID_MESSAGES as MSG } from "../constants/plaidMessages";
import { httpStatus } from "./httpStatus";
import { isDemoRefusal } from "./isDemoRefusal";
import { isPlaidNotConfigured } from "./isPlaidNotConfigured";
import { rejectedWriteDetail } from "./rejectedWriteDetail";

const FORBIDDEN = 403;
const REFUSED = 422;

/** What happened to a bank whose save failed, in the person's words (see PLAID_CONNECT_FAILURE_MESSAGES). */
export function plaidConnectFailure(error: unknown): string {
  const status = httpStatus(error);
  if (typeof status !== "number") return FAILURE.unknownOutcome;
  if (isPlaidNotConfigured(error)) return MSG.notConfigured;
  if (isDemoRefusal(error)) return FAILURE.demo;
  if (isRateLimited(error)) return FAILURE.rateLimited;
  if (status === FORBIDDEN) return FAILURE.notAllowed;
  if (status === REFUSED) return FAILURE.refused(rejectedWriteDetail(error, FAILURE.notSaved));
  return FAILURE.notSaved;
}
