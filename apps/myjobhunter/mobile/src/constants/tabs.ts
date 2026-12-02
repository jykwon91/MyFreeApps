import type { AppTab } from "@platform/mobile";

export const DASHBOARD_TAB: AppTab = { name: "index", title: "Dashboard" };
export const APPLICATIONS_TAB: AppTab = { name: "applications", title: "Applications" };
export const PROFILE_TAB: AppTab = { name: "profile", title: "Profile" };
export const MORE_TAB: AppTab = { name: "more", title: "More" };

/** In the order the tab bar shows them. */
export const TABS: readonly AppTab[] = [DASHBOARD_TAB, APPLICATIONS_TAB, PROFILE_TAB, MORE_TAB];
