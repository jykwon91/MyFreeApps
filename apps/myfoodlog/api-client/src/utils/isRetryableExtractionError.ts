import { RETRYABLE_EXTRACTION_ERRORS } from "../constants/extractionErrorCode";
import type { ExtractionErrorCode } from "../types/dish-extraction/extraction-error-code";

export function isRetryableExtractionError(code: ExtractionErrorCode): boolean {
  return RETRYABLE_EXTRACTION_ERRORS.includes(code);
}
