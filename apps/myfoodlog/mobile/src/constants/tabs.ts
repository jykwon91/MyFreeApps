import type { AppTab } from "@platform/mobile";

export const NOW_TAB: AppTab = { name: "index", title: "Now" };
export const PLACES_TAB: AppTab = { name: "places", title: "Places" };
export const MORE_TAB: AppTab = { name: "more", title: "More" };

/** In the order the tab bar shows them; Now opens first. */
export const TABS: readonly AppTab[] = [NOW_TAB, PLACES_TAB, MORE_TAB];
