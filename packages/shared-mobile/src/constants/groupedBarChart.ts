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
 * The same, for the month labels under the bars, with room to spare. Measured on the iOS system font at 12 pt:
 * "May" (the widest of the twelve month names) is 23.7 pt at text scale 1 (0.66 of the font size per character) and
 * 78.7 pt at scale 3.571 (0.61: the glyphs grow a little slower than the text), and a year label such as "May 26" is
 * 41.7 pt (0.58, as the digits and space are narrower). Roboto's capitals and lowercase are no wider. 0.7 covers all of
 * them, so a label the plan says fits does fit, and is never cut to "M...".
 */
export const CHART_LABEL_CHAR_WIDTH_RATIO = 0.7;
export const CHART_Y_AXIS_PADDING = 8;
export const CHART_LABEL_LINE_HEIGHT_RATIO = 1.3;
/** The gap between gridlines is one of these times a power of ten, so every label reads as a round number. */
export const NICE_STEP_MULTIPLES = [1, 2, 2.5, 5, 10] as const;
/** Gridline spacing for a chart with nothing to show, so the axis still reads 0 upward. */
export const EMPTY_CHART_STEP = 1;
