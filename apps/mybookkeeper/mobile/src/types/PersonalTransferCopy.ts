import type { WriteFailureCopy } from "./WriteFailureCopy";

/** What a screen says around marking a transaction a personal transfer and taking that back. */
export interface PersonalTransferCopy {
  /** The Undo button's spoken hint on the "marked" toast. */
  undoHint: string;
  markFailure: WriteFailureCopy;
  unmarkFailure: WriteFailureCopy;
}
