import type { MoreMenuItem } from "@platform/mobile";

export const SUPPORT_ROUTE = "/support-myfreeapps";
export const SUPPORT_SCREEN_TITLE = "Support MyFreeApps";
/** Where Back goes from the Support screen, as it opens from this tab. */
export const SUPPORT_BACK_TITLE = "Settings";

/** The menu's way to the Support screen, which is part of the app rather than a page of the website. */
export const SUPPORT_MENU_ITEM: MoreMenuItem = { label: SUPPORT_SCREEN_TITLE, screen: SUPPORT_ROUTE };
