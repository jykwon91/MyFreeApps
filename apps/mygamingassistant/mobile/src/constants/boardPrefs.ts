/** The file, in the app's documents, holding what the map boards keep on this phone: each side's loadout and the pinned lineups. */
export const BOARD_PREFS_FILE = "board-prefs.json";

/** The saved values' names, the website's own (`mga.loadout.<game>.<side>`, `mga.pins.<game>.<map>.<side>`), so a value means the same on both. */
export const LOADOUT_KEY_PREFIX = "mga.loadout";
export const PINS_KEY_PREFIX = "mga.pins";

/** How the board file is named in what is reported when it can't be read or saved. */
export const BOARD_PREFS_LABEL = "map board settings (pins and loadout)";
export const BOARD_PREFS_CODE = "board_prefs";
