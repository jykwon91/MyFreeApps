import { PERSONAL_TRANSFER_LABELS as L } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import { actionFailureCopy } from "../lib/writeFailureCopy";
import type { PersonalTransferCopy } from "../types/PersonalTransferCopy";

export const PERSONAL_TRANSFER_PHONE_MESSAGES = {
  undo: "Undo",
  undoHint: `Puts it back, the same as "${L.unmark}"`,
  /** The detail line that names the state, beside the button that takes it back. */
  factLabel: "Personal transfer",
  /** A transaction that's gone can't be marked; this section isn't refreshed by the screen's pull-down. */
  gone: "I can't find that transaction anymore. It may have been deleted.",
} as const;

/** Marking or putting back sets a state, so sending either again ends the same as once. A 422's own reason is shown by runWrite. */
const MARK_FAILURE = actionFailureCopy("mark that as a personal transfer", "safe", { gone: PERSONAL_TRANSFER_PHONE_MESSAGES.gone });

const UNMARK_FAILURE = actionFailureCopy("put that back", "safe", { gone: PERSONAL_TRANSFER_PHONE_MESSAGES.gone });

export const TRANSACTION_PERSONAL_TRANSFER_COPY: PersonalTransferCopy = {
  undoHint: PERSONAL_TRANSFER_PHONE_MESSAGES.undoHint,
  markFailure: MARK_FAILURE,
  unmarkFailure: UNMARK_FAILURE,
};
