import type { AppTab } from "@platform/mobile";

/** The More tab. The back button of a screen opened from More takes its title. */
export const MORE_TAB: Pick<AppTab, "name" | "title"> = { name: "more", title: "More" };

/** The route name of the tabs, which sit under a screen opened from a tab. */
export const TABS_ROUTE_NAME = "(tabs)";
