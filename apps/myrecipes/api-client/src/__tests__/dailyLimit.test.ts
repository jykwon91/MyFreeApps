import { describe, expect, it } from "vitest";
import { DAILY_LIMIT_ERROR_CODE, DAILY_LIMIT_MESSAGE } from "../constants/dailyLimit";
import { isDailyLimitError } from "../utils/isDailyLimitError";

describe("isDailyLimitError", () => {
  it("is true only for the daily-limit code in the error's detail", () => {
    expect(isDailyLimitError({ status: 429, data: { detail: { code: DAILY_LIMIT_ERROR_CODE, message: "x" } } })).toBe(true);
    expect(isDailyLimitError({ status: 429, data: { detail: "Too many requests" } })).toBe(false);
    expect(isDailyLimitError({ status: 429, data: { detail: { code: "other" } } })).toBe(false);
    expect(isDailyLimitError({ status: 429 })).toBe(false);
    expect(isDailyLimitError(null)).toBe(false);
    expect(isDailyLimitError(undefined)).toBe(false);
  });

  it("says when the limit resets", () => {
    expect(DAILY_LIMIT_MESSAGE).toBe("Today's limit is used up; it resets at midnight UTC.");
  });
});
