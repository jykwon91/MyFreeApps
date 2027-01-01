import type { LeaseAttachmentKind } from "../types/lease/lease-attachment-kind";

/**
 * Attachment kinds the tenant email can carry.
 *
 * Mirrors backend ``LEASE_EMAIL_ATTACHMENT_KINDS`` in
 * ``app/services/leases/lease_email_service.py``.
 */
export const LEASE_EMAIL_ATTACHMENT_KINDS: readonly LeaseAttachmentKind[] = [
  "rendered_original",
  "signed_lease",
] as const;
