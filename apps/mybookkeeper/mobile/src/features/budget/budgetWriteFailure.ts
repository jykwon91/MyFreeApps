import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { forbiddenMessage } from "@mybookkeeper/api-client/utils/forbiddenMessage";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { writeOutcome } from "@platform/core/utils/writeOutcome";
import { BUDGET_WRITE_MESSAGES as MESSAGES } from "../../constants/budget";

/** Why a budget couldn't be saved or removed. Setting a budget is safe to send twice, so a lost answer says to try again. The server answers 409 only for an archived category. */
export function budgetWriteFailure(error: unknown): string {
  if (writeOutcome(error) === "unknown") return MESSAGES.unsure;
  switch (httpStatus(error)) {
    case 403:
      return forbiddenMessage(error, { demo: MESSAGES.demo, viewOnly: MESSAGES.viewOnly });
    case 404:
      return MESSAGES.gone;
    case 409:
      return MESSAGES.archived;
    default:
      return rejectedWriteDetail(error, MSG.saveFailed);
  }
}
