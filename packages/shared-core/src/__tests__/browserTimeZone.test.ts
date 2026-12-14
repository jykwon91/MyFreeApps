import { afterEach, describe, expect, it, vi } from "vitest";
import { browserTimeZone } from "../utils/browserTimeZone";

function deviceReports(timeZone: string | undefined) {
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
}

describe("browserTimeZone", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is the zone the device is set to", () => {
    deviceReports("America/Denver");
    expect(browserTimeZone()).toBe("America/Denver");
  });

  it.each(["Not/AZone", "", undefined])("is null when the device reports %s", (zone) => {
    deviceReports(zone);
    expect(browserTimeZone()).toBeNull();
  });
});
