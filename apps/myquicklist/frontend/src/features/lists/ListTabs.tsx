import { Tabs } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { LISTS_TABS_ID_PREFIX, TAB_PILL_CLASS, TAB_STRIP_CLASS } from "@/constants/listTabs";

interface ListTabsProps {
  /** Already in tab order (orderListTabs). */
  tabs: readonly QuickList[];
  selectedId: string;
  onSelect: (listId: string) => void;
}

function pillClass(selected: boolean): string {
  const tone = selected ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-muted";
  return `${TAB_PILL_CLASS} ${tone} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`;
}

/** One tab per list with its open count ("Groceries 4"), scrolling sideways on a phone. */
export default function ListTabs({ tabs, selectedId, onSelect }: ListTabsProps) {
  return (
    <Tabs
      tabs={tabs.map((list) => ({ value: list.id, label: LISTS_COPY.tabLabel(list.name, list.open_count) }))}
      value={selectedId}
      onChange={onSelect}
      idPrefix={LISTS_TABS_ID_PREFIX}
      ariaLabel={LISTS_COPY.tabsLabel}
      className={TAB_STRIP_CLASS}
      tabClassName={pillClass}
      testId="list-tabs"
    />
  );
}
