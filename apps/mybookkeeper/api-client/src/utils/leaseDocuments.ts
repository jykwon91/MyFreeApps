import type { SignedLeaseAttachment } from "../types/lease/signed-lease-attachment";
import { RENT_RECEIPT_KIND } from "./rentReceipts";

/** A lease's files other than its rent receipts, which have a list of their own, in the order the server sent them. */
export function leaseDocuments(attachments: readonly SignedLeaseAttachment[] | undefined): SignedLeaseAttachment[] {
  return (attachments ?? []).filter((attachment) => attachment.kind !== RENT_RECEIPT_KIND);
}
