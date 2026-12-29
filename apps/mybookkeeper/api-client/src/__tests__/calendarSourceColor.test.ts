import { describe, expect, it } from "vitest";
import { CALENDAR_SOURCE_COLORS, CALENDAR_UNKNOWN_SOURCE_COLOR } from "../constants/calendarSourceColors";
import { CALENDAR_SOURCES } from "../types/calendar/calendar-source";
import { getSourceColor } from "../utils/calendarSourceColor";

describe("getSourceColor", () => {
  it("gives every source the app knows its own color", () => {
    const colors = CALENDAR_SOURCES.map(getSourceColor);
    expect(colors.every((color) => color !== CALENDAR_UNKNOWN_SOURCE_COLOR)).toBe(true);
    expect(new Set(colors).size).toBe(CALENDAR_SOURCES.length);
  });

  it("falls back for a channel the app doesn't know yet, a color no known source has", () => {
    expect(getSourceColor("some-new-channel")).toBe(CALENDAR_UNKNOWN_SOURCE_COLOR);
    expect(Object.values(CALENDAR_SOURCE_COLORS)).not.toContain(CALENDAR_UNKNOWN_SOURCE_COLOR);
  });
});
