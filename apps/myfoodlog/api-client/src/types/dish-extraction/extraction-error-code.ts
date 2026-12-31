/** The `detail.code` of a failed POST /visits/extract-dishes (app.core.extraction_error_code). */
export type ExtractionErrorCode =
  | "daily_cap_reached"
  | "extraction_rate_limited"
  | "extraction_unavailable"
  | "extraction_not_configured"
  | "transcript_rejected"
  | "extraction_bad_reply";
