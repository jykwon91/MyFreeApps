import { PAYMENT_REVIEW_MESSAGES as MESSAGES, PAYMENT_REVIEW_SERVER_DETAILS as DETAILS } from "../src/constants/paymentReview";
import { reviewRejectionMessage } from "../src/features/paymentReview/paymentReviewFailure";

function refused(status: number | undefined, detail: unknown) {
  return { status, data: { detail } };
}

describe("reviewRejectionMessage", () => {
  it("shows the server's own reason for a 422 we have no wording for", () => {
    const reason = "This payment was just linked to a tenant. Check it before marking it personal";
    expect(reviewRejectionMessage(refused(422, reason))).toBe(reason);
  });

  it("prefers our wording when the detail is one we recognize", () => {
    expect(reviewRejectionMessage(refused(422, DETAILS.applicantGone))).toBe(MESSAGES.tenantGone);
    expect(reviewRejectionMessage(refused(422, DETAILS.noTarget))).toBe(MESSAGES.noTarget);
    expect(reviewRejectionMessage(refused(404, DETAILS.alreadyResolved))).toBe(MESSAGES.alreadyHandled);
  });

  it("keeps the usual wording for anything that isn't a refusal", () => {
    expect(reviewRejectionMessage(refused(500, "deadlock detected"))).toBe(MESSAGES.couldntSave);
    expect(reviewRejectionMessage(refused(403, "Forbidden"))).toBe(MESSAGES.viewerRefused);
    expect(reviewRejectionMessage(refused(undefined, undefined))).toBe(MESSAGES.unreachable);
  });

  it("falls back to the usual wording for a 422 with no readable reason", () => {
    expect(reviewRejectionMessage(refused(422, ""))).toBe(MESSAGES.couldntSave);
    expect(reviewRejectionMessage(refused(422, undefined))).toBe(MESSAGES.couldntSave);
  });
});
