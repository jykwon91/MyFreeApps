/**
 * Argument for ``emailSignedLeaseToTenant``.
 *
 * Mirrors backend ``EmailLeaseToTenantRequest``. Leaving out
 * ``attachmentIds`` emails every emailable file; a given list must name at
 * least one file of this lease.
 */
export interface EmailLeaseToTenantRequest {
  leaseId: string;
  attachmentIds?: string[];
}
