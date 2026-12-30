/** How the calendar draws a source in the current theme. */
export interface CalendarSourceColors {
  /** Fill for a source slug (a fallback for one the app doesn't know). */
  colorOf: (source: string) => string;
  /** Text, and the hatch stripes, drawn over a fill. */
  label: string;
}
