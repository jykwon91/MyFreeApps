import { describe, expect, it } from "vitest";
import { retryAfterSeconds } from "../utils/retryAfterSeconds";

const NOW = Date.parse("2026-12-28T12:00:00Z");

describe("retryAfterSeconds", () => {
  it("reads whole seconds", () => {
    expect(retryAfterSeconds("720", NOW)).toBe(720);
    expect(retryAfterSeconds(" 0 ", NOW)).toBe(0);
  });

  it("reads an HTTP date as the seconds until it, rounded up, and a date already past as now", () => {
    expect(retryAfterSeconds("Mon, 28 Dec 2026 12:02:00 GMT", NOW)).toBe(120);
    expect(retryAfterSeconds("Mon, 28 Dec 2026 12:00:00 GMT", NOW + 500)).toBe(0);
    expect(retryAfterSeconds("Mon, 28 Dec 2026 11:00:00 GMT", NOW)).toBe(0);
    expect(retryAfterSeconds("Mon, 28 Dec 2026 12:00:01 GMT", NOW + 200)).toBe(1);
  });

  it("is null when the header is missing or unreadable", () => {
    expect(retryAfterSeconds(null, NOW)).toBeNull();
    expect(retryAfterSeconds(undefined, NOW)).toBeNull();
    expect(retryAfterSeconds("  ", NOW)).toBeNull();
    expect(retryAfterSeconds("soon", NOW)).toBeNull();
    expect(retryAfterSeconds("-5", NOW)).toBeNull();
    expect(retryAfterSeconds("1.5", NOW)).toBeNull();
  });
});
