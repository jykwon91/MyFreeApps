import type { AttributionReviewItem } from "@mybookkeeper/api-client/types/attribution/attribution-review-item";
import { lapsedLine, rowLabel } from "../src/features/paymentReview/paymentReviewDisplay";

function aRent(overrides: Partial<AttributionReviewItem> = {}): AttributionReviewItem {
  return {
    id: "r1",
    transaction_id: "tx1",
    proposed_applicant_id: "a1",
    proposed_property_id: null,
    confidence: "fuzzy",
    status: "pending",
    created_at: "2026-03-03T12:00:00Z",
    resolved_at: null,
    transaction: {
      id: "tx1",
      transaction_date: "2026-03-03",
      amount: "1200.00",
      vendor: "Zelle",
      payer_name: "Jane S.",
      description: null,
      property_id: null,
      channel: null,
    },
    proposed_applicant: { id: "a1", legal_name: "Jane Smith" },
    proposed_property: null,
    house_choices: [],
    ...overrides,
  };
}

describe("why a payment from a tenant whose lease ran out still asks", () => {
  it("names the lease end and what to do about it", () => {
    const item = aRent({ lapsed_tenancy_ended_on: "2025-06-30" });
    expect(lapsedLine(item)).toBe(
      "Jane Smith's lease ended June 30, 2025 and the tenancy is still open: confirm, or record a renewal or end the tenancy to stop these.",
    );
    expect(rowLabel(item)).toContain("the tenancy is still open");
  });

  it("is absent when the lease has not lapsed", () => {
    expect(lapsedLine(aRent({ lapsed_tenancy_ended_on: null }))).toBeNull();
    expect(lapsedLine(aRent())).toBeNull();
  });
});
