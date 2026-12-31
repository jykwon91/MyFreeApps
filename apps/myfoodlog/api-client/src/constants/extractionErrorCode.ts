import type { ExtractionErrorCode } from "../types/dish-extraction/extraction-error-code";

export const EXTRACTION_ERROR_CODE = {
  DAILY_CAP_REACHED: "daily_cap_reached",
  RATE_LIMITED: "extraction_rate_limited",
  UNAVAILABLE: "extraction_unavailable",
  NOT_CONFIGURED: "extraction_not_configured",
  TRANSCRIPT_REJECTED: "transcript_rejected",
  BAD_REPLY: "extraction_bad_reply",
} as const satisfies Record<string, ExtractionErrorCode>;

/** Codes where the same transcript can succeed on a later try; the others won't change by waiting. */
export const RETRYABLE_EXTRACTION_ERRORS: readonly ExtractionErrorCode[] = [
  EXTRACTION_ERROR_CODE.RATE_LIMITED,
  EXTRACTION_ERROR_CODE.UNAVAILABLE,
  EXTRACTION_ERROR_CODE.BAD_REPLY,
];
