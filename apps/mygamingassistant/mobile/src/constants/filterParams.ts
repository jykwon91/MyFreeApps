/** The address params that carry a map's filters. The website's own names, so a link means the same on both. */
export const FILTER_PARAM = {
  side: "side",
  utilities: "util",
  zone: "zone",
  agent: "agent",
} as const;

/** The address params that carry the minimap and the lineup the board was opened on, also the website's names. */
export const BOARD_PARAM = {
  pins: "pins",
  lineup: "lineup",
} as const;

/** A slug in a param: letters, digits, hyphens and underscores, so a mangled link can't send anything else. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
