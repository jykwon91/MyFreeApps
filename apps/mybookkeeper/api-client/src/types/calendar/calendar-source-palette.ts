/** Every colour the calendar draws a source with, in one theme. */
export interface CalendarSourcePalette {
  /** Text, and the hatch stripes, drawn over a source's fill. */
  label: string;
  /** Fill per known source slug. */
  sources: Record<string, string>;
  /** Fill for a source slug the app doesn't know yet. */
  unknown: string;
}
