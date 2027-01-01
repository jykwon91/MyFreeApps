import { SegmentedControl } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { formatCount } from "@myquicklist/api-client/utils/formatCount";
import { useMemo } from "react";
import { View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";

interface ListTabsProps {
  /** Already in tab order. */
  tabs: readonly QuickList[];
  selectedId: string;
  onSelect: (listId: string) => void;
}

/** One segment per list with its open count ("Groceries 4", read "Groceries, 4 open"), sliding sideways. */
export default function ListTabs({ tabs, selectedId, onSelect }: ListTabsProps) {
  const segments = useMemo(
    () =>
      tabs.map((list) => {
        const count = formatCount(list.open_count);
        return { value: list.id, label: `${list.name} ${count}`, accessibilityLabel: LISTS_COPY.tabA11yLabel(list.name, count) };
      }),
    [tabs],
  );
  return (
    <View testID={TEST_IDS.listTabs}>
      <SegmentedControl accessibilityLabel={LISTS_COPY.tabsLabel} isScrollable onChange={onSelect} segments={segments} value={selectedId} />
    </View>
  );
}
