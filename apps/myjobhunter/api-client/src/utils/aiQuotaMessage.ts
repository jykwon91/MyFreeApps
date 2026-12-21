import { isRecord } from "@platform/core/utils/isRecord";
import { AI_QUOTA_CODES } from "../constants/aiQuotaCodes";

/**
 * The server's own message (it names the reset time) for a 429 that is a daily AI cap, or null for
 * anything else, including the short-window rate limits.
 */
export function aiQuotaMessage(error: unknown): string | null {
  if (!isRecord(error) || !isRecord(error.data) || !isRecord(error.data.detail)) return null;
  const { code, reason } = error.data.detail;
  return typeof code === "string" && AI_QUOTA_CODES.includes(code) && typeof reason === "string" && reason ? reason : null;
}
