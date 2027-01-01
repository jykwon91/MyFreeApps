import type { LeaseExtensionSummary } from "./lease-extension-summary";
import type { SignedLeaseAttachment } from "./signed-lease-attachment";
import type { SignedLeaseStatus } from "./signed-lease-status";
import type { SignedLeaseTemplateLink } from "./signed-lease-template-link";

export interface SignedLeaseDetail {
  id: string;
  user_id: string;
  organization_id: string;
  /** Resolved list of templates contributing to this lease, ordered by pick order. Empty for imported leases. */
  templates: SignedLeaseTemplateLink[];
  applicant_id: string;
  /** Decrypted applicant name from applicants.legal_name. Null if not set. */
  applicant_legal_name: string | null;
  listing_id: string | null;
  /** The house this lease's rent is filed under. Null = none recorded. */
  property_id: string | null;
  kind: "generated" | "imported";
  values: Record<string, unknown>;
  status: SignedLeaseStatus;
  starts_on: string | null;
  ends_on: string | null;
  notes: string | null;
  generated_at: string | null;
  sent_at: string | null;
  signed_at: string | null;
  ended_at: string | null;
  /** Per-lease toggle for the auto-email-tenant-on-first-generate behavior. */
  auto_email_tenant: boolean;
  /** Stamped on the most recent successful tenant email send (auto or manual). */
  last_emailed_to_tenant_at: string | null;
  /** Only on a generate response: seconds until a manual send can go, set when the automatic first-generate email was skipped because the lease-email allowance is spent. Null otherwise. */
  auto_email_skipped_retry_after_seconds?: number | null;
  created_at: string;
  updated_at: string;
  attachments: SignedLeaseAttachment[];
  /** The server's one rule for "these documents are what the tenant was given": no re-rendering, no more originals. */
  documents_locked: boolean;
  /** The most-recent live extension (seed excluded), or null when the lease
   *  is at its original term. Drives the Undo button's 30-day gating. */
  latest_extension: LeaseExtensionSummary | null;
  /** When this lease IS a successor, references the prior lease it supersedes. */
  parent_lease_id: string | null;
  /** ID of the live successor (a lease whose parent_lease_id points at this
   *  one). Null when no successor exists yet. Drives the "New lease"
   *  button's enabled state. */
  successor_lease_id: string | null;
}
