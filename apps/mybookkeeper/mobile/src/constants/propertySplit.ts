import { PROPERTY_SPLIT_LABELS } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import { DEMO_WORKSPACE_REFUSED } from "@mybookkeeper/api-client/constants/demoRefusal";
import { WRITE_RATE_LIMITED_MESSAGE, WRITE_TOO_LARGE_MESSAGE } from "@mybookkeeper/api-client/constants/writeFailureMessages";
import type { WriteFailureCopy } from "../types/WriteFailureCopy";

/** Phone-only wording around the shared split labels. */
export const PROPERTY_SPLIT_MESSAGES = {
  confirmRemoveTitle: "Remove this split?",
  confirmRemoveAction: "Remove split",
  statusAccessibilityLabel: "Split total",
} as const;

/** Saving and removing replace the whole split, so trying again is always safe, even when no answer came back. */
function splitFailureCopy(fallback: string, viewOnly: string): WriteFailureCopy {
  return {
    noResponse: fallback,
    viewOnly,
    demo: DEMO_WORKSPACE_REFUSED,
    gone: "I can't find that transaction anymore. It may have been deleted.",
    conflict: fallback,
    invalid: fallback,
    serverError: fallback,
    other: fallback,
    rateLimited: WRITE_RATE_LIMITED_MESSAGE,
    tooLarge: WRITE_TOO_LARGE_MESSAGE,
  };
}

export const SAVE_SPLIT_FAILURE = splitFailureCopy(PROPERTY_SPLIT_LABELS.saveFailed, "You have view-only access, so I can't split this.");
export const REMOVE_SPLIT_FAILURE = splitFailureCopy(PROPERTY_SPLIT_LABELS.removeFailed, "You have view-only access, so I can't remove this split.");
