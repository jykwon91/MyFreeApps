import { Tabs } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { LISTS_TABS_ID_PREFIX, TAB_STRIP_CLASS } from "@/constants/listTabs";
import { tabBadgeClass, tabPillClass } from "@/utils/tabPillClass";

interface ListTabsProps {
  /** Already in tab order. */
  tabs: readonly QuickList[];
  selectedId: string;
  onSelect: (listId: string) => void;
}

/** One tab per list with its open count as a badge, scrolling sideways on a phone. */
export default function ListTabs({ tabs, selectedId, onSelect }: ListTabsProps) {
  return (
    <Tabs
      tabs={tabs.map((list) => ({
        value: list.id,
        label: list.name,
        badge: String(list.open_count),
        badgeContext: LISTS_COPY.openCountContext,
      }))}
      value={selectedId}
      onChange={onSelect}
      idPrefix={LISTS_TABS_ID_PREFIX}
      ariaLabel={LISTS_COPY.tabsLabel}
      className={TAB_STRIP_CLASS}
      tabClassName={tabPillClass}
      badgeClassName={tabBadgeClass}
      testId="list-tabs"
    />
  );
}
