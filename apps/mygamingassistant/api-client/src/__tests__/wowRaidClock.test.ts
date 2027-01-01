import { afterEach, describe, expect, it, vi } from "vitest";
import { formatRaidClock } from "../wow/lib/raidTime";

const PULL_ISO = "2026-06-01T20:00:00Z";

describe("formatRaidClock on an engine that ignores the zone's name", () => {
  afterEach(() => vi.restoreAllMocks());

  /** An engine that formats the time but never reports a time zone name, as an engine without `timeZoneName` support would. */
  function ignoreZoneName() {
    const real = Intl.DateTimeFormat;
    vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (locale?: string | string[], format?: Intl.DateTimeFormatOptions) {
      const { timeZoneName: _ignored, ...rest } = format ?? {};
      return new real(locale, rest);
    } as unknown as typeof Intl.DateTimeFormat);
  }

  it.each([
    ["west of GMT", 360, "GMT-6"],
    ["east of GMT", -120, "GMT+2"],
    ["a half hour east", -330, "GMT+5:30"],
    ["a quarter hour east", -345, "GMT+5:45"],
    ["GMT itself", 0, "GMT"],
  ])("still says the zone, as the phone's offset from GMT: %s", (_name, getTimezoneOffset, suffix) => {
    ignoreZoneName();
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(getTimezoneOffset);
    const clock = formatRaidClock(PULL_ISO, { locale: "en-US" });
    expect(clock).toMatch(/^\d{1,2}:\d{2}\s?[AP]M /);
    expect(clock.slice(clock.search(/[AP]M /) + 3)).toBe(suffix);
  });

  it("leaves the zone off for a zone it was told to use, rather than say the phone's", () => {
    ignoreZoneName();
    expect(formatRaidClock(PULL_ISO, { locale: "en-US", timeZone: "UTC" })).toMatch(/^8:00\s?PM$/);
  });

  it("is unchanged where the engine names the zone", () => {
    expect(formatRaidClock(PULL_ISO, { locale: "en-US", timeZone: "UTC" })).toMatch(/^8:00\s?PM UTC$/);
  });
});
