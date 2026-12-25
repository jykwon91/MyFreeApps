export const CHART_Y_AXIS_WIDTH = 44;
export const CHART_BAR_GAP = 2;
export const CHART_MIN_GROUP_GAP = 8;
export const CHART_MAX_BAR_WIDTH = 24;
export const CHART_SECTIONS = 3;
export const CHART_LABEL_ROW_HEIGHT = 24;
export const CHART_LEGEND_SWATCH = 10;
/** Rough width of a character as a share of the font size, for sizing around text we can't measure before it's drawn. */
export const CHART_CHAR_WIDTH_RATIO = 0.6;
/**
 * The same, per kind of character, for the labels under the bars: a label's width is the sum of its characters', so
 * "Jan" and "Jan 25" are each estimated closely instead of by one factor. Measured on the iOS system font at 12 pt,
 * "May" (the widest month name) is 23.7 pt (0.66 per character) and "May 26" 41.7 pt (0.58). Letters at 0.7, digits at
 * 0.6 and a space at 0.3 give 25.2 pt and 43.2 pt, a little over what was drawn, so a label the plan says fits does
 * fit and is never cut to "M...". Roboto's glyphs are no wider; Android is not measured.
 */
export const CHART_LABEL_LETTER_WIDTH_RATIO = 0.7;
export const CHART_LABEL_DIGIT_WIDTH_RATIO = 0.6;
export const CHART_LABEL_SPACE_WIDTH_RATIO = 0.3;
export const CHART_Y_AXIS_PADDING = 8;
export const CHART_LABEL_LINE_HEIGHT_RATIO = 1.3;
/** The gap between gridlines is one of these times a power of ten, so every label reads as a round number. */
export const NICE_STEP_MULTIPLES = [1, 2, 2.5, 5, 10] as const;
/** Gridline spacing for a chart with nothing to show, so the axis still reads 0 upward. */
export const EMPTY_CHART_STEP = 1;
