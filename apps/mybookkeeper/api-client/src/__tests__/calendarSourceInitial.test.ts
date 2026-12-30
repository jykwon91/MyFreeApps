import { describe, expect, it } from "vitest";
import { getSourceInitial, getSourceLabel } from "../constants/calendarSources";
import { CALENDAR_SOURCES } from "../types/calendar/calendar-source";

describe("getSourceInitial", () => {
  it("is one upper-case letter, the first of the source's name", () => {
    for (const source of CALENDAR_SOURCES) {
      const initial = getSourceInitial(source);
      expect(initial, source).toMatch(/^[A-Z]$/);
      expect(getSourceLabel(source).startsWith(initial), source).toBe(true);
    }
  });

  it("tells every known source apart, which is the whole point of showing it", () => {
    const initials = CALENDAR_SOURCES.map(getSourceInitial);
    expect(new Set(initials).size).toBe(CALENDAR_SOURCES.length);
    expect(initials.join("")).toBe("AVFRDMT");
  });

  it("falls back to the first letter of a source the app doesn't know yet", () => {
    expect(getSourceInitial("some-new-channel")).toBe("S");
  });
});
