import type { WriteFailure } from "@mybookkeeper/api-client/types/write/write-failure";

export interface AddDocumentFailureBannerProps {
  leaseId: string;
  failure: WriteFailure;
  /** The error behind the failure, which says whether the lease locked. */
  error: unknown;
}
