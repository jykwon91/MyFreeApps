import type { AttributionApplicantSummary } from "./attribution-applicant-summary";
import type { AttributionPropertySummary } from "./attribution-property-summary";
import type { AttributionTransactionSummary } from "./attribution-transaction-summary";

export interface AttributionReviewItem {
  id: string;
  transaction_id: string;
  proposed_applicant_id: string | null;
  proposed_property_id: string | null;
  confidence: "fuzzy" | "unmatched";
  status: "pending" | "confirmed" | "rejected" | "personal" | "dismissed";
  created_at: string;
  resolved_at: string | null;
  transaction: AttributionTransactionSummary | null;
  proposed_applicant: AttributionApplicantSummary | null;
  proposed_property: AttributionPropertySummary | null;
  /** The houses to choose between when the tenant has leases at two houses on the payment's date; else empty. */
  house_choices: AttributionPropertySummary[];
  /** The day the proposed tenant's lease ran out, when that was long before this payment and the tenancy was never ended; else null. */
  lapsed_tenancy_ended_on?: string | null;
}
