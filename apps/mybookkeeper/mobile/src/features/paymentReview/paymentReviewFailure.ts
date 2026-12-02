import { PAYMENT_REVIEW_MESSAGES as MESSAGES, PAYMENT_REVIEW_SERVER_DETAILS as DETAILS } from "../../constants/paymentReview";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";

function serverDetail(error: unknown): unknown {
  return (error as { data?: { detail?: unknown } } | null)?.data?.detail;
}

/** Somebody already dealt with it, so the row leaves the list and nothing went wrong. */
export function wasAlreadyHandled(error: unknown): boolean {
  return serverDetail(error) === DETAILS.alreadyResolved;
}

/** Our own wording for a detail the server is known to send, or undefined for any other. */
function knownDetailMessage(error: unknown): string | undefined {
  if (wasAlreadyHandled(error)) return MESSAGES.alreadyHandled;
  const detail = serverDetail(error);
  if (detail === DETAILS.noTarget) return MESSAGES.noTarget;
  if (detail === DETAILS.applicantGone) return MESSAGES.tenantGone;
  if (detail === DETAILS.propertyGone) return MESSAGES.propertyGone;
  return undefined;
}

/**
 * `reviewFailureMessage`, except that a 422 whose detail we have no wording for shows the server's
 * own reason ("this payment was just linked to a tenant"), which says what to do next.
 */
export function reviewRejectionMessage(error: unknown): string {
  return knownDetailMessage(error) ?? rejectedWriteDetail(error, reviewFailureMessage(error));
}

/** The server reuses 404 and 422 for different things, so only its words can tell them apart. */
export function reviewFailureMessage(error: unknown): string {
  const known = knownDetailMessage(error);
  if (known !== undefined) return known;
  switch (httpStatus(error)) {
    case undefined:
      return MESSAGES.unreachable;
    case 403:
      return MESSAGES.viewerRefused;
    case 404:
      return MESSAGES.gone;
    default:
      return MESSAGES.couldntSave;
  }
}
