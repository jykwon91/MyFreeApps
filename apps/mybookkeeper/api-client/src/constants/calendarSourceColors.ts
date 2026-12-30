import type { CalendarSourcePalette } from "../types/calendar/calendar-source-palette";
import type { CalendarThemeMode } from "../types/calendar/calendar-theme-mode";

/**
 * Colours per source, one palette per theme, shared by the website and the phone.
 *
 * Light fills are dark enough for white labels, dark fills light enough for the dark page's
 * own near-black labels: a single fill can't do both, because a fill that passes 3:1 against
 * the dark theme's muted (hover/pressed) background is already too light for a white label.
 * Each source keeps one colour family in both themes (a tenancy stays amber/brown-to-yellow, the
 * fallback navy-to-pale-blue), so the colour still means the same thing when the theme flips and when text is cut off.
 * `calendarSourceColors.test.ts` holds both palettes to the contrast and colour-blind
 * distinctness it documents, and fails the build if a value slips.
 */
export const CALENDAR_SOURCE_PALETTES: Record<CalendarThemeMode, CalendarSourcePalette> = {
  light: {
    label: "#ffffff",
    sources: {
      airbnb: "#cb1308",
      vrbo: "#a14b83",
      furnished_finder: "#08553a",
      rotating_room: "#5d1ac4",
      direct: "#6d6864",
      manual: "#577241", // also hatched: see calendarHatch
      lease: "#512601",
    },
    unknown: "#222e71",
  },
  dark: {
    label: "#020817", // the dark theme's --background
    sources: {
      airbnb: "#fe602c",
      vrbo: "#e97bb6",
      furnished_finder: "#5da586",
      rotating_room: "#a689fd",
      direct: "#cac0bb",
      manual: "#a4c97f", // also hatched: see calendarHatch
      lease: "#ffcd31",
    },
    unknown: "#98c8fa",
  },
};
