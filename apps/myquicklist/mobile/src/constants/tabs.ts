import type { AppTab } from "@platform/mobile";

export const CAPTURE_TAB: AppTab = { name: "index", title: "Capture" };
export const LISTS_TAB: AppTab = { name: "lists", title: "Lists" };
export const MORE_TAB: AppTab = { name: "more", title: "More" };

/** In the order the tab bar shows them; Capture opens first. */
export const TABS: readonly AppTab[] = [CAPTURE_TAB, LISTS_TAB, MORE_TAB];

/** The Capture tab's path. */
export const CAPTURE_PATH = "/";
