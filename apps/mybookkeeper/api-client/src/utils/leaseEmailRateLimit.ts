import { LEASE_EMAIL_RATE_LIMITED_CODE } from "../constants/leaseEmailLimits";
import type { LeaseEmailRateLimit } from "../types/lease/lease-email-rate-limit";
import { errorDetail } from "./errorDetail";
import { httpStatus } from "./httpStatus";

/**
 * The lease email allowance's 429, or null for any other failure.
 *
 * The wait comes from the body (``detail.retry_after_seconds``): the shared base query
 * keeps no response headers, so Retry-After never reaches here.
 */
export function leaseEmailRateLimit(error: unknown): LeaseEmailRateLimit | null {
  if (httpStatus(error) !== 429) return null;
  const detail = errorDetail(error) as { code?: unknown; retry_after_seconds?: unknown } | null | undefined;
  if (detail?.code !== LEASE_EMAIL_RATE_LIMITED_CODE) return null;
  const seconds = detail.retry_after_seconds;
  return { retryAfterSeconds: typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0 ? seconds : null };
}
