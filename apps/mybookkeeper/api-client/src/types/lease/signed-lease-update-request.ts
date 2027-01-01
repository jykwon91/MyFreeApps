import type { SignedLeaseStatus } from "./signed-lease-status";

export interface SignedLeaseUpdateRequest {
  notes?: string | null;
  status?: SignedLeaseStatus;
  values?: Record<string, unknown>;
  /** Per-lease toggle for the auto-email-tenant-on-generate behavior. */
  auto_email_tenant?: boolean;
  /** Move the lease to another house, at any status. A listing for a different house is cleared. */
  property_id?: string;
  /** Fills in the start of a lease that has none (an older import). The server refuses to change one that is set. */
  starts_on?: string;
}
