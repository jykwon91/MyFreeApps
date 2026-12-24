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

  it("still says the zone, as the phone's offset from GMT", () => {
    ignoreZoneName();
    const offset = -new Date(PULL_ISO).getTimezoneOffset();
    const hours = Math.floor(Math.abs(offset) / 60);
    const minutes = Math.abs(offset) % 60;
    const expected = `GMT${offset < 0 ? "-" : "+"}${hours}${minutes === 0 ? "" : `:${String(minutes).padStart(2, "0")}`}`;
    expect(formatRaidClock(PULL_ISO, { locale: "en-US" })).toMatch(new RegExp(`^\\d{1,2}:00\\s?[AP]M ${expected}$`));
  });

  it("leaves the zone off for a zone it was told to use, rather than say the phone's", () => {
    ignoreZoneName();
    expect(formatRaidClock(PULL_ISO, { locale: "en-US", timeZone: "UTC" })).toMatch(/^8:00\s?PM$/);
  });

  it("is unchanged where the engine names the zone", () => {
    expect(formatRaidClock(PULL_ISO, { locale: "en-US", timeZone: "UTC" })).toMatch(/^8:00\s?PM UTC$/);
  });
});
