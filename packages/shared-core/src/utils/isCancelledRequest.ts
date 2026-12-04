import { ABORT_ERROR_NAME, CANCELED_ERROR_NAME } from "../constants/cancelledRequests";

const CANCELLED_ERROR_NAMES: ReadonlySet<unknown> = new Set([ABORT_ERROR_NAME, CANCELED_ERROR_NAME]);

/**
 * Whether a request was cancelled rather than answered. RTK Query aborts an in-flight request, and
 * rejects it with a serialized "AbortError", when the API cache is reset (sign-out, workspace switch).
 * The API client cancels one held while its account signed out or was replaced: that throws axios's
 * "CanceledError", whose name the shared base query keeps. Either way the caller has been moved on
 * from, so there is nothing to tell the user.
 */
export function isCancelledRequest(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && CANCELLED_ERROR_NAMES.has(error.name);
}
