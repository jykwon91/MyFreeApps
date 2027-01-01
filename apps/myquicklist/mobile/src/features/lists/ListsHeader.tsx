import { SearchField, useTheme } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";
import ListsState from "./ListsState";
import ListTabs from "./ListTabs";

interface ListsHeaderProps {
  searchText: string;
  /** Goes up each time a widget link asks for the cursor in the search field. */
  searchFocusCount: number;
  onSearchText: (text: string) => void;
  /** In sort order, as GET /lists returns them; undefined until loaded. */
  lists: readonly QuickList[] | undefined;
  /** In tab order. */
  tabs: readonly QuickList[];
  selected: QuickList | undefined;
  isSearching: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onSelect: (listId: string) => void;
}

/** Above the notes: the search field, then the skeleton, the lists' load error, their stale note, and the segments. */
export default function ListsHeader({ searchText, searchFocusCount, onSearchText, lists, tabs, selected, isSearching, isError, isRetrying, onRetry, onSelect }: ListsHeaderProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
      <View style={{ paddingHorizontal: spacing.lg }} testID={TEST_IDS.listsSearch}>
        {/* A new key remounts the field with the cursor in it: the shared field has no way to take focus on request. */}
        <SearchField
          accessibilityLabel={LISTS_COPY.searchLabel}
          onChangeText={onSearchText}
          autoFocus={searchFocusCount > 0}
          key={searchFocusCount}
          onClear={() => onSearchText("")}
          placeholder={LISTS_COPY.searchLabel}
          value={searchText}
        />
      </View>
      <ListsState isError={isError} isRetrying={isRetrying} lists={lists} onRetry={onRetry} />
      {lists !== undefined && !isSearching && selected !== undefined ? <ListTabs onSelect={onSelect} selectedId={selected.id} tabs={tabs} /> : null}
    </View>
  );
}
