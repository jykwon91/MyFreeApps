import { actionFailureCopy } from "../lib/writeFailureCopy";
import { PERSONAL_TRANSFER_LABELS as L } from "@mybookkeeper/api-client/constants/personalTransferLabels";

/** Wording only the phone uses; the rest is shared from the api-client's PERSONAL_TRANSFER_LABELS. */
export const PERSONAL_TRANSFER_SENDER_MESSAGES = {
  loading: "Loading the senders I skip",
  removing: "Removing…",
  tryAgain: "Try again",
  forgetHint: "Asks you to confirm first",
} as const;

export const PERSONAL_TRANSFER_SENDER_SKELETON_ROWS = ["a", "b", "c"];

export const SENDER_ALREADY_REMOVED = "That sender was already removed.";

/** Stopping a skip that already went through just answers "gone", so sending it again is safe. */
export const FORGET_SENDER_FAILURE = actionFailureCopy("stop skipping that sender", "safe", {
  invalid: L.forgetFailed,
  other: L.forgetFailed,
  gone: SENDER_ALREADY_REMOVED,
});
