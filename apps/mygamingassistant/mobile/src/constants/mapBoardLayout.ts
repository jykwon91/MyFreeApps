/** A lineup's stand and landing stills, stacked in its row. The skeleton draws the same boxes. */
export const LINEUP_THUMB_WIDTH = 64;
export const LINEUP_THUMB_HEIGHT = 40;

/** The map's picture above its lineups: small enough that the first lineup shows on a short phone. */
export const MINIMAP_THUMB_SIZE = 120;

/**
 * The most a game's or map's name grows with the phone's text size. Past it a one-word name (VALORANT) is wider than its card
 * and breaks mid-word; the tagline and every other line keep growing.
 */
export const CARD_TITLE_MAX_FONT_SCALE = 2;

/** A map card's picture, and how many cards fit across. */
export const MAP_CARD_PICTURE_SIZE = 48;
export const MAP_COLUMNS = 2;

/** The height of a game card's two lines, set on the card so its placeholder can be exactly as tall. */
export const GAME_NAME_LINE_HEIGHT = 24;
export const GAME_TAGLINE_LINE_HEIGHT = 20;

/** How many stand-ins a loading screen draws. */
export const GAME_SKELETON_CARDS = 2;
export const MAP_SKELETON_ROWS = 3;
export const LINEUP_SKELETON_ROWS = 4;

/** The chip that names a lineup's side, by which side it is. */
export const SIDE_TONE = { side_a: "warning", side_b: "info" } as const;

/** The row the board was opened on is scrolled to this far down the list's height (0 is the top). */
export const FOCUSED_ROW_VIEW_POSITION = 0.2;
/** How many times the board tries again to bring that row into view after the list says it isn't drawn yet. */
export const MAX_SCROLL_TRIES = 4;
/** The bar down the left of the row the board was opened on. */
export const FOCUSED_ROW_BAR = 4;

/** The pin button's picture. */
export const PIN_ICON_SIZE = 22;
/** A round-mode card's stills: as wide as the card, this much taller than wide is. */
export const ROUND_CARD_ASPECT_RATIO = 16 / 9;
