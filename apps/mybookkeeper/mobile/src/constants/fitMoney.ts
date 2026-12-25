/** The longest amount (by characters) shown on one line: a negative figure with 12 dollar digits, just under a trillion dollars. A longer one wraps after a comma at the floor size. */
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
 * (the test works it out from the padding, border and these constants). An amount longer than FIT_MONEY_WORST_CASE is shown at the floor size and wraps after a comma, so no digit is hidden
 * and it can't read as a smaller number.
 */
export const FIT_MONEY_MIN_FONT_SCALE = 0.22;
