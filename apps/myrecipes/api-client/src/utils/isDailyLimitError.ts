import { DAILY_LIMIT_ERROR_CODE } from "../constants/dailyLimit";

/** True when the server refused a call because the day's limit is spent (not the hourly one). */
export function isDailyLimitError(error: unknown): boolean {
  const detail = (error as { data?: { detail?: unknown } } | null | undefined)?.data?.detail;
  return typeof detail === "object" && detail !== null && "code" in detail && detail.code === DAILY_LIMIT_ERROR_CODE;
}
