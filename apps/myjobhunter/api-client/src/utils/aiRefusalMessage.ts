import { isRecord } from "@platform/core/utils/isRecord";
import { AI_REFUSAL_CODES } from "../constants/aiRefusalCodes";
import { AI_REFUSAL_MESSAGES } from "../constants/aiRefusalMessages";
import type { AiRefusalCode } from "../types/ai-refusal-code";

function isRefusalCode(code: unknown): code is AiRefusalCode {
  return AI_REFUSAL_CODES.some((known) => known === code);
}

/**
 * The message for a refused AI call (a spent daily cap, AI off, or not open to this user): the
 * server's own words, which name the reset time, else our fixed line. Null for any other error,
 * including the short-window rate limits.
 */
export function aiRefusalMessage(error: unknown): string | null {
  if (!isRecord(error) || !isRecord(error.data) || !isRecord(error.data.detail)) return null;
  const { code, reason } = error.data.detail;
  if (!isRefusalCode(code)) return null;
  return typeof reason === "string" && reason ? reason : AI_REFUSAL_MESSAGES[code];
}
