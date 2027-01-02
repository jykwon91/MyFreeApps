import { isNoResponse } from "@platform/core/utils/isNoResponse";
import { PHOTO_IMPORT_MAX_MEGABYTES, PHOTO_IMPORT_MAX_MEGAPIXELS } from "../constants/photoImport";
import { CONNECTION_MESSAGES } from "../constants/connectionCopy";
import { DAILY_LIMIT_MESSAGE } from "../constants/dailyLimit";
import { isDailyLimitError } from "./isDailyLimitError";
import { requestErrorStatus } from "./requestErrorStatus";

/** What to tell the user when reading a recipe from a photo fails. */
export function photoImportErrorMessage(error: unknown): string {
  if (isNoResponse(error)) return CONNECTION_MESSAGES.photoImport;
  switch (requestErrorStatus(error)) {
    case 413:
      return `That photo is too large (max ${PHOTO_IMPORT_MAX_MEGABYTES} MB and ${PHOTO_IMPORT_MAX_MEGAPIXELS} megapixels). Try a smaller or compressed version.`;
    case 415:
      return "That file isn't a photo we can read. Use a JPG, PNG or WebP.";
    case 422:
      return "We couldn't read a recipe from that photo. Try a clearer or better-lit photo.";
    case 429:
      if (isDailyLimitError(error)) return DAILY_LIMIT_MESSAGE;
      return "You've imported a lot of photos recently. Give it a few minutes and try again.";
    case 503:
      return "Photo import isn't available right now.";
    default:
      return "Something went wrong — please try again.";
  }
}
