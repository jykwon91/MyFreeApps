import type { MoreMenuItem } from "../types/MoreMenuItem";

export const SUPPORT_ROUTE = "/support-myfreeapps";
export const SUPPORT_SCREEN_TITLE = "Support MyFreeApps";

/** A menu's way to the Support screen, which is part of every app rather than a page of its website. */
export const SUPPORT_MENU_ITEM: MoreMenuItem = { label: SUPPORT_SCREEN_TITLE, screen: SUPPORT_ROUTE };
