import type { LoanPayeeKind } from "@mybookkeeper/api-client/types/loan-payee/loan-payee-kind";

export interface LoanPayeeActions {
  tag: (kind: LoanPayeeKind) => Promise<boolean>;
  untag: () => Promise<boolean>;
  /** The kind being saved, so only the tapped button spins. */
  pendingKind: LoanPayeeKind | null;
  isUntagging: boolean;
  /** Either write in flight: nothing else may be sent. */
  isBusy: boolean;
}
