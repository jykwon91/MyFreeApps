import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { isDemoRefusal } from "@mybookkeeper/api-client/utils/isDemoRefusal";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { writeOutcome } from "@platform/core/utils/writeOutcome";
import { HOLDING_WRITE_MESSAGES as MESSAGES } from "../../constants/investments";

const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const UNPROCESSABLE = 422;

/**
 * Why a holding couldn't be added or changed. Adding twice makes a second holding of the same thing only until the
 * server answers 409, so a lost answer to an add says to check before trying again; a change can be sent twice
 * safely, so it says that. A refusal never says to try again: sending the same thing again would be refused again.
 */
export function holdingWriteFailure(error: unknown, action: "add" | "change"): string {
  if (writeOutcome(error) === "unknown") return action === "add" ? MESSAGES.addUnsure : MESSAGES.saveUnsure;
  switch (httpStatus(error)) {
    case FORBIDDEN:
      return isDemoRefusal(error) ? MESSAGES.demo : MESSAGES.viewOnly;
    case NOT_FOUND:
      return MESSAGES.gone;
    case CONFLICT:
      return MSG.duplicate;
    default:
      return rejectedWriteDetail(error, MESSAGES.other);
  }
}

/** Why a holding couldn't be removed, when the server refused on purpose; null for a failure that may succeed when tried again. */
export function holdingRemovalRefusal(error: unknown): string | null {
  const status = httpStatus(error);
  if (status === FORBIDDEN) return isDemoRefusal(error) ? MESSAGES.demo : MESSAGES.viewOnly;
  if (status === UNPROCESSABLE) return rejectedWriteDetail(error, MESSAGES.removeRefused);
  return null;
}

/**
 * Why a holding couldn't be removed. A removal sent twice does no harm (the second finds it gone), so a lost answer
 * says trying again is safe; a refusal, or any other answer the server chose to give, never says to try again.
 */
export function holdingRemovalFailure(error: unknown): string {
  const refusal = holdingRemovalRefusal(error);
  if (refusal !== null) return refusal;
  return writeOutcome(error) === "unknown" ? MESSAGES.removeUnsure : MESSAGES.removeFailed;
}
