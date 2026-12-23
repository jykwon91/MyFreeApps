import { LEASE_EMAIL_ATTACHMENT_KINDS } from "../constants/leaseEmailAttachmentKinds";
import type { SignedLeaseAttachment } from "../types/lease/signed-lease-attachment";

/** The files of a lease that the tenant email can carry. */
export function emailableLeaseAttachments(attachments: SignedLeaseAttachment[]): SignedLeaseAttachment[] {
  return attachments.filter((a) => LEASE_EMAIL_ATTACHMENT_KINDS.includes(a.kind));
}
