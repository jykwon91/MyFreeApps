import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { CLASSES_PATH } from "@mygamingassistant/api-client/wow/data/classes/classesConfig";
import { RACES_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/races/racesConfig";

export const SERVER_STATUS_PAGE_PATH = "/wow-forever/server-status";

/** The WoW Forever pages the phone has. A page joins the menu, the Games tab and the screen map together. */
export const PHONE_WOW_PAGES: ReadonlySet<GameFeature["path"]> = new Set([CLASSES_PATH, RACES_PAGE_PATH, SERVER_STATUS_PAGE_PATH]);

/** Menu pages that also have a page per entry, one segment below them. */
export const PHONE_WOW_DETAIL_PAGES: ReadonlySet<GameFeature["path"]> = new Set([CLASSES_PATH, RACES_PAGE_PATH]);

/** The menu's route inside the WoW stack. */
export const WOW_MENU_ROUTE = "index";

export const WOW_GAME_NAME = "WoW Forever";

export const WOW_MENU_MESSAGES = {
  moreComing: "More WoW Forever pages are coming to the app.",
  statusFailed: "Couldn't check the servers",
  loading: "Checking the servers",
} as const;

/** How many page titles the Games tab names before "& more". */
export const PHONE_TAGLINE_TITLES = 3;
export const PHONE_TAGLINE_MORE = "& more";

export const WOW_MENU_ICON_SIZE = 24;
export const WOW_MENU_SKELETON_WIDTH = "60%";
