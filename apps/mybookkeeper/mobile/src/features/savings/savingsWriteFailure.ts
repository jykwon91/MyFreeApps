import { forbiddenMessage } from "@mybookkeeper/api-client/utils/forbiddenMessage";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { refusedRequestDetail } from "@mybookkeeper/api-client/utils/refusedRequestDetail";
import { writeOutcome } from "@platform/core/utils/writeOutcome";
import { SAVINGS_WRITE_MESSAGES as MESSAGES } from "../../constants/savings";
import type { SavingsWriteWording } from "../../types/SavingsWriteWording";

/** Why a Savings write failed: a view-only member, the demo, a refusal's own reason (such as the daily research limit), or that the outcome is unknown. */
export function savingsWriteFailure(error: unknown, wording: SavingsWriteWording): string {
  if (writeOutcome(error) === "unknown") return wording.unsure;
  const status = httpStatus(error);
  if (status === 403) return forbiddenMessage(error, { demo: MESSAGES.demo, viewOnly: MESSAGES.viewOnly });
  if (status === 404 && wording.gone) return wording.gone;
  return refusedRequestDetail(error, wording.fallback);
}
