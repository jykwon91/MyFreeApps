/** The longest amount (by characters) shown on one line: a negative figure with 12 dollar digits, just under a trillion dollars. A longer one wraps after a comma, over at most FIT_MONEY_LONG_MAX_LINES lines. */
export const FIT_MONEY_WORST_CASE = "-$999,999,999,999.99";

/** The widest a character can be, as a fraction of the font size (a bold digit; the sign, commas and point are narrower), so a width worked out with this is an upper bound. */
export const FIT_MONEY_GLYPH_WIDTH_EM = 0.6;

/** How much larger than normal iOS draws text at its largest accessibility size (React Native's UIContentSizeCategoryAccessibilityExtraExtraExtraLarge). */
export const FIT_MONEY_LARGEST_TEXT_SCALE = 3.571;

/** The narrowest phone screen the page is built for, in points. */
export const FIT_MONEY_NARROWEST_SCREEN_WIDTH = 320;

/**
 * The smallest share of its size an amount shrinks to. Chosen so FIT_MONEY_WORST_CASE, in the headline's 24-point
 * type at FIT_MONEY_LARGEST_TEXT_SCALE, fits the headline card on a FIT_MONEY_NARROWEST_SCREEN_WIDTH screen with a margin
 * (the test works it out from the padding, border and these constants). An amount longer than FIT_MONEY_WORST_CASE starts at full size, wraps after a comma, and shrinks (to this floor at most) only when it
 * won't fit FIT_MONEY_LONG_MAX_LINES lines, so no digit is hidden and it can't read as a smaller number.
 */
export const FIT_MONEY_MIN_FONT_SCALE = 0.22;

/** How many lines an amount longer than FIT_MONEY_WORST_CASE may wrap over before it shrinks. At the floor size 3 lines hold over three times the characters of one, far past any amount the app stores. */
export const FIT_MONEY_LONG_MAX_LINES = 3;
