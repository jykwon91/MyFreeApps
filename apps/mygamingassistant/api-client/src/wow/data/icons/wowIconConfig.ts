import iconBuild from "./wowIconBuild.json";

/**
 * In-game icons are served same-origin by the API (`app/api/wow_icons.py`) from
 * object storage, at `{WOW_ICON_BASE}/{build}/{fileDataId}.webp` — so they also
 * load inside the Discord Activity. Published by `python -m scripts.wow_icons.publish`.
 */
export const WOW_ICON_API_PATH = "/wow/icons";
/** The website's address for them. The phone app puts its API's base URL before `WOW_ICON_API_PATH` instead. */
export const WOW_ICON_BASE = `/api${WOW_ICON_API_PATH}`;

/** The client build the published icons are from: `wowIcons.json`'s, without loading that map. */
export const WOW_ICON_BUILD: string = iconBuild.build;

/** The sizes icons are drawn at (CSS px); the published art is 64px, sharp up to 32px at 2x. */
export const GAME_ICON_SIZES = [16, 24, 32, 40, 48] as const;

/** An in-game icon on a toggle option (profession, class, talent tree): big enough to read at a glance. */
export const TOGGLE_ICON_SIZE = 24;
