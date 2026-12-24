import { LEASE_EMAIL_RATE_LIMITED_DETAIL } from "../constants/leaseEmailLimits";
import { errorDetail } from "./errorDetail";
import { httpStatus } from "./httpStatus";

/** A lease email refused for its per-lease or per-user allowance; nothing was queued or changed. */
export function isLeaseEmailRateLimited(error: unknown): boolean {
  return httpStatus(error) === 429 && errorDetail(error) === LEASE_EMAIL_RATE_LIMITED_DETAIL;
}
