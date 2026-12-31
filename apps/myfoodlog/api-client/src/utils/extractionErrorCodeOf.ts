import { isRecord } from "@platform/core/utils/isRecord";
import { EXTRACTION_ERROR_CODE } from "../constants/extractionErrorCode";
import type { ExtractionErrorCode } from "../types/dish-extraction/extraction-error-code";

const KNOWN_CODES: readonly string[] = Object.values(EXTRACTION_ERROR_CODE);

/** The stable code of a failed extraction, read from an RTK Query error (`data.detail.code`); null for any other failure. */
export function extractionErrorCodeOf(error: unknown): ExtractionErrorCode | null {
  if (!isRecord(error) || !isRecord(error.data) || !isRecord(error.data.detail)) return null;
  const { code } = error.data.detail;
  if (typeof code !== "string" || !KNOWN_CODES.includes(code)) return null;
  return code as ExtractionErrorCode;
}
