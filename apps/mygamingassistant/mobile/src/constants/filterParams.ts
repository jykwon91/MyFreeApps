/** The address params that carry a map's filters. The website's own names, so a link means the same on both. */
export const FILTER_PARAM = {
  side: "side",
  utilities: "util",
  zone: "zone",
  agent: "agent",
} as const;

/** The address params that carry the minimap, the lineup the board was opened on and round mode (`round=1`), also the website's names. */
export const BOARD_PARAM = {
  pins: "pins",
  lineup: "lineup",
  round: "round",
} as const;

/** A slug in a param: letters, digits, hyphens and underscores, so a mangled link can't send anything else. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

/** What `round` is when round mode is on. */
export const ROUND_MODE_VALUE = "1";
