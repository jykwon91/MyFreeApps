import { describe, expect, it } from "vitest";
import { englishRelativeTime } from "../wow/lib/englishRelativeTime";
import { relativeTime } from "../wow/lib/raidTime";

const UNITS: readonly Intl.RelativeTimeFormatUnit[] = ["second", "minute", "hour", "day", "month", "year"];
const VALUES = [-1_000_000, -1_000, -400, -45, -3, -2, -1, 0, 1, 2, 3, 45, 400, 1_000, 1_000_000];

describe("englishRelativeTime", () => {
  it.each(UNITS.flatMap((unit) => VALUES.map((value) => [unit, value] as const)))(
    "says %s %i as Intl.RelativeTimeFormat does in English",
    (unit, value) => {
      expect(englishRelativeTime(value, unit)).toBe(new Intl.RelativeTimeFormat("en-US", { numeric: "auto" }).format(value, unit));
    },
  );
});

describe("relativeTime without Intl.RelativeTimeFormat", () => {
  const original = Intl.RelativeTimeFormat;

  it("falls back to the English words", () => {
    const now = Date.UTC(2026, 0, 1);
    const expected = [relativeTime(now + 3 * 86_400_000, now), relativeTime(now - 86_400_000, now), relativeTime(now, now)];
    Object.defineProperty(Intl, "RelativeTimeFormat", { value: undefined, configurable: true });
    try {
      expect([relativeTime(now + 3 * 86_400_000, now), relativeTime(now - 86_400_000, now), relativeTime(now, now)]).toEqual(expected);
    } finally {
      Object.defineProperty(Intl, "RelativeTimeFormat", { value: original, configurable: true });
    }
  });
});
