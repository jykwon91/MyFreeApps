import type { CalendarSourcePalette } from "../types/calendar/calendar-source-palette";
import type { CalendarThemeMode } from "../types/calendar/calendar-theme-mode";

/**
 * Colours per source, one palette per theme, shared by the website and the phone.
 *
 * Light fills are dark enough for white labels, dark fills light enough for the dark page's
 * own near-black labels: a single fill can't do both, because a fill that passes 3:1 against
 * the dark theme's muted (hover/pressed) background is already too light for a white label.
 * `calendarSourceColors.test.ts` holds both palettes to the contrast and colour-blind
 * distinctness it documents, and fails the build if a value slips.
 */
export const CALENDAR_SOURCE_PALETTES: Record<CalendarThemeMode, CalendarSourcePalette> = {
  light: {
    label: "#ffffff",
    sources: {
      airbnb: "#cf1002",
      vrbo: "#a919d9",
      furnished_finder: "#0f6450",
      rotating_room: "#6b2689",
      direct: "#6e6779",
      manual: "#597241", // also hatched: see calendarHatch
      lease: "#77252d",
    },
    unknown: "#394555",
  },
  dark: {
    label: "#020817", // the dark theme's --background
    sources: {
      airbnb: "#f36e43",
      vrbo: "#dbbafe",
      furnished_finder: "#60a98c",
      rotating_room: "#bb78f8",
      direct: "#8c96aa",
      manual: "#8eecaa", // also hatched: see calendarHatch
      lease: "#ffcd2f",
    },
    unknown: "#c6cecd",
  },
};
