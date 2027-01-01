/** The shortest a multi-line text field is drawn, so a note box looks like a note box and not a single line. */
export const MULTILINE_FIELD_MIN_HEIGHT = 96;

/**
 * The most of the window a multi-line field's minimum may grow to with the phone's text size, so at the largest sizes the
 * box never fills the screen: with the keyboard up (about 40% of a phone) the field, its label and the buttons still show.
 * It only limits growth: a minimum a caller asks for at the default size is never cut.
 */
export const MULTILINE_FIELD_MAX_SCREEN_SHARE = 0.4;
