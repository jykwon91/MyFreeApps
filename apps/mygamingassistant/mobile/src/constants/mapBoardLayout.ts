/** A lineup's stand and landing stills, stacked in its row. The skeleton draws the same boxes. */
export const LINEUP_THUMB_WIDTH = 64;
export const LINEUP_THUMB_HEIGHT = 40;

/** The map's picture above its lineups: small enough that the first lineup shows on a short phone. */
export const MINIMAP_THUMB_SIZE = 120;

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
