import type { TabScreenOptions } from "./TabScreenOptions";

/** What a Tabs navigator hands its custom `header`: the screen's route, options and navigation. */
export type TabScreenHeaderProps = Parameters<NonNullable<TabScreenOptions["header"]>>[0];
