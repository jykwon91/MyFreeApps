import TabScreenHeader from "../components/TabScreenHeader";
import type { TabScreenHeaderProps } from "../types/TabScreenHeaderProps";

/** The Tabs navigator's `header` option: one function for every screen, so the header isn't remounted on each render. */
export function renderTabScreenHeader(props: TabScreenHeaderProps) {
  return <TabScreenHeader {...props} />;
}
