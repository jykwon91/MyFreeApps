import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import type { WriteFailure } from "@mybookkeeper/api-client/types/write/write-failure";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { writeFailure } from "@mybookkeeper/api-client/utils/writeFailure";
import { HOLDING_WRITE_MESSAGES as MESSAGES } from "../../constants/investments";

/** A refusal (as opposed to an answer lost on the way): sending the same thing again would be refused again. */
function refusal(failure: WriteFailure, error: unknown, action: "add" | "change"): string | null {
  switch (failure) {
    case "viewOnly":
      return MESSAGES.viewOnly;
    case "demo":
      return MESSAGES.demo;
    case "gone":
      return action === "add" ? MESSAGES.accountGone : MESSAGES.gone;
    case "conflict":
      return MSG.duplicate;
    case "invalid":
      return rejectedWriteDetail(error, MESSAGES.other);
    case "rateLimited":
    case "tooLarge":
    case "other":
      return MESSAGES.other;
    case "noResponse":
    case "serverError":
      return null;
  }
}

/**
 * Why a holding couldn't be added or changed. Adding twice makes a second holding of the same thing only until the
 * server answers 409, so a lost answer to an add says to check before trying again; a change can be sent twice
 * safely, so it says that. A refusal never says to try again: sending the same thing again would be refused again.
 */
export function holdingWriteFailure(error: unknown, action: "add" | "change"): string {
  const reason = refusal(writeFailure(error), error, action);
  if (reason !== null) return reason;
  return action === "add" ? MESSAGES.addUnsure : MESSAGES.saveUnsure;
}

/** Why a holding couldn't be removed, when the server refused on purpose; null for a failure that may succeed when tried again. */
export function holdingRemovalRefusal(error: unknown): string | null {
  const failure = writeFailure(error);
  if (failure === "viewOnly") return MESSAGES.viewOnly;
  if (failure === "demo") return MESSAGES.demo;
  if (failure === "invalid") return rejectedWriteDetail(error, MESSAGES.removeRefused);
  return null;
}

/**
 * Why a holding couldn't be removed. A removal sent twice does no harm (the second finds it gone), so a lost answer
 * says trying again is safe; a refusal, or any other answer the server chose to give, never says to try again.
 */
export function holdingRemovalFailure(error: unknown): string {
  const reason = holdingRemovalRefusal(error);
  if (reason !== null) return reason;
  const failure = writeFailure(error);
  return failure === "noResponse" || failure === "serverError" ? MESSAGES.removeUnsure : MESSAGES.removeFailed;
}
