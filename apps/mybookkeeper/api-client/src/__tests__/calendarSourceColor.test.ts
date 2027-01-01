import { describe, expect, it } from "vitest";
import { CALENDAR_SOURCE_PALETTES } from "../constants/calendarSourceColors";
import { CALENDAR_SOURCES } from "../types/calendar/calendar-source";
import type { CalendarThemeMode } from "../types/calendar/calendar-theme-mode";
import { getSourceColor } from "../utils/calendarSourceColor";

const MODES: CalendarThemeMode[] = ["light", "dark"];

describe("getSourceColor", () => {
  for (const mode of MODES) {
    it(`gives every source the app knows its own ${mode} color`, () => {
      const colors = CALENDAR_SOURCES.map((source) => getSourceColor(source, mode));
      expect(colors.every((color) => color !== CALENDAR_SOURCE_PALETTES[mode].unknown)).toBe(true);
      expect(new Set(colors).size).toBe(CALENDAR_SOURCES.length);
    });

    it(`falls back in ${mode} for a channel the app doesn't know yet, a color no known source has`, () => {
      expect(getSourceColor("some-new-channel", mode)).toBe(CALENDAR_SOURCE_PALETTES[mode].unknown);
      expect(Object.values(CALENDAR_SOURCE_PALETTES[mode].sources)).not.toContain(CALENDAR_SOURCE_PALETTES[mode].unknown);
    });
  }

  it("covers exactly the sources the app knows, in both themes", () => {
    for (const mode of MODES) {
      expect(Object.keys(CALENDAR_SOURCE_PALETTES[mode].sources).sort()).toEqual([...CALENDAR_SOURCES].sort());
    }
  });
});
