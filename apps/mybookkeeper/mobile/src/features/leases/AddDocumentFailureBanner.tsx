import { LEASE_DOCUMENTS_LOCKED_MESSAGE, LEASE_VALUE_LOCKED_MESSAGE } from "@mybookkeeper/api-client/constants/leaseDocumentsLocked";
import { isLeaseDocumentsLockedFailure } from "@mybookkeeper/api-client/utils/isLeaseDocumentsLockedFailure";
import { unreadableLeaseDateMessage } from "@mybookkeeper/api-client/utils/unreadableLeaseDateMessage";
import { isLeaseValueLockedFailure } from "@mybookkeeper/api-client/utils/isLeaseValueLockedFailure";
import { Banner, goBackOr } from "@platform/mobile";
import { LEASE_DOCUMENT_MESSAGES as MESSAGES } from "../../constants/leaseDocuments";
import type { AddDocumentFailureBannerProps } from "../../types/AddDocumentFailureBannerProps";
import { ADD_DOCUMENT_COPY } from "./addDocumentFailure";

export default function AddDocumentFailureBanner({ leaseId, failure, error, fields }: AddDocumentFailureBannerProps) {
  const unreadableDate = unreadableLeaseDateMessage(error, fields);
  if (unreadableDate) return <Banner message={unreadableDate} />;
  if (isLeaseDocumentsLockedFailure(error)) {
    // The picker behind this screen has caught up with the lock, so going back shows what can still be picked.
    return <Banner actions={[{ label: MESSAGES.backToPicking, onPress: () => goBackOr(`/leases/${leaseId}/add-document`) }]} message={LEASE_DOCUMENTS_LOCKED_MESSAGE} />;
  }
  if (isLeaseValueLockedFailure(error)) return <Banner message={LEASE_VALUE_LOCKED_MESSAGE} />;
  return <Banner message={ADD_DOCUMENT_COPY[failure]} />;
}
