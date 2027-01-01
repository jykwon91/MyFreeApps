import type { WriteFailure } from "@mybookkeeper/api-client/types/write/write-failure";

export interface AddDocumentFailureBannerProps {
  leaseId: string;
  failure: WriteFailure;
  /** The error behind the failure, which says whether the lease locked. */
  error: unknown;
  /** The form's fields, to name a refused date by its label. */
  fields: readonly { key: string; display_label: string }[];
}
