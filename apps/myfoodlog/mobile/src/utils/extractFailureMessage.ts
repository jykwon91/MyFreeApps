import { EXTRACTION_ERROR_CODE } from "@myfoodlog/api-client/constants/extractionErrorCode";
import { extractionErrorCodeOf } from "@myfoodlog/api-client/utils/extractionErrorCodeOf";
import { VOICE_COPY } from "../constants/voice";

/**
 * Why the words didn't become suggestions: the day's lookups are spent, too many were tried in a short while, or the
 * server couldn't make them. Routed on the server's `detail.code`, never on a status alone.
 */
export function extractFailureMessage(error: unknown): string {
  const code = extractionErrorCodeOf(error);
  if (code === EXTRACTION_ERROR_CODE.DAILY_CAP_REACHED) return VOICE_COPY.extractLimit;
  if (code === EXTRACTION_ERROR_CODE.RATE_LIMITED) return VOICE_COPY.extractRateLimited;
  return VOICE_COPY.extractFailedKept;
}
