import { apiErrorParts } from "@platform/core/utils/apiErrorParts";
import { VOICE_COPY } from "../constants/voice";

const DAILY_LIMIT_STATUS = 429;

/** Why the words didn't become suggestions: the day's lookups are spent, or the server couldn't be reached. */
export function extractFailureMessage(error: unknown): string {
  return apiErrorParts(error).status === DAILY_LIMIT_STATUS ? VOICE_COPY.extractLimit : VOICE_COPY.extractFailedKept;
}
