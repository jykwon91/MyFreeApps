import { isNoResponse } from "@platform/core/utils/isNoResponse";
import { CONNECTION_MESSAGES } from "../constants/connectionCopy";
import { DAILY_LIMIT_MESSAGE } from "../constants/dailyLimit";
import { isDailyLimitError } from "./isDailyLimitError";
import { requestErrorStatus } from "./requestErrorStatus";

/** What to tell the user when a discovery search fails. */
export function discoverySearchErrorMessage(error: unknown): string {
  if (isNoResponse(error)) return CONNECTION_MESSAGES.discoverySearch;
  switch (requestErrorStatus(error)) {
    case 422:
      return "We couldn't find recipes for that. Try a dish name, like “mexican flan”.";
    case 429:
      if (isDailyLimitError(error)) return DAILY_LIMIT_MESSAGE;
      return "You've run a lot of searches in the last hour. Give it a few minutes and try again.";
    case 503:
      return "Recipe discovery isn't available right now. Try again shortly.";
    default:
      return "Something went wrong searching — please try again.";
  }
}
