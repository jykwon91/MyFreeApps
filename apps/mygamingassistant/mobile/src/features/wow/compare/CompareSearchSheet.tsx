import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { findClass, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { EXAMPLE_ITEM_IDS, MIN_ITEM_QUERY_LENGTH } from "@mygamingassistant/api-client/wow/data/itemSearchConfig";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import type { ItemSearchState } from "@mygamingassistant/api-client/wow/types/itemSearchState";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { exampleItemNames } from "@mygamingassistant/api-client/wow/lib/itemSearch";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import { KeyboardAwareScroll, LoadingButton, SearchField, SectionError, SheetHeader, SheetModal, useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { COMPARE_ANNOUNCE_DELAY_MS, COMPARE_MESSAGES, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import CompareSearchFilters from "./CompareSearchFilters";
import CompareSearchRow from "./CompareSearchRow";
import CompareSearchSkeleton from "./CompareSearchSkeleton";

interface CompareSearchSheetProps {
  isOpen: boolean;
  onClose: () => void;
  itemLabel: string;
  classId: WowClassId;
  list: ClientItemsState;
  search: ItemSearchState;
  onPick: (item: ClientItem) => void;
  /** Where to go when the list won't load: the same item from pasted text. */
  onPasteText: () => void;
}

/** Search the game files for an item by name: the matches in a sheet over the screen, so the keyboard has the room. */
export default function CompareSearchSheet({ isOpen, onClose, itemLabel, classId, list, search, onPick, onPasteText }: CompareSearchSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFile();
  const className = findClass(classId)?.name ?? classId;
  const ready = list.status === "ready" ? list.list : null;
  const count = search.searchable && ready ? COMPARE_COPY.searchCount(search.result.items.length, search.result.fuzzy) : "";
  useAnnouncement(isOpen ? count : "", "polite", { delayMs: COMPARE_ANNOUNCE_DELAY_MS });

  const notices: string[] = [];
  if (ready && !search.searchable) {
    notices.push(search.query.trim() !== "" ? COMPARE_COPY.searchTooShort(MIN_ITEM_QUERY_LENGTH) : COMPARE_COPY.searchHint(exampleItemNames(ready, EXAMPLE_ITEM_IDS)));
  }
  if (ready && search.searchable && search.result.items.length === 0) notices.push(COMPARE_COPY.noMatches(search.debounced.trim()));
  const hiddenByClass = ready && search.searchable && search.classOnly ? search.result.hiddenByClass : 0;
  const textStyle = { fontSize: fontSize.md, color: colors.foreground };
  const mutedStyle = { fontSize: fontSize.sm, color: colors.mutedForeground };

  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose} testID={COMPARE_TEST_IDS.sheet}>
      <SheetHeader actions={[{ label: COMPARE_MESSAGES.searchClose, onPress: onClose }]} title={COMPARE_MESSAGES.searchSheetTitle(itemLabel)} />
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.md, padding: spacing.lg }} keyboardDismissMode="on-drag">
        <SearchField
          autoFocus
          accessibilityLabel={COMPARE_COPY.searchNameLabel}
          onChangeText={search.setQuery}
          onClear={() => search.setQuery("")}
          placeholder={COMPARE_COPY.searchPlaceholder(itemLabel)}
          value={search.query}
        />
        <CompareSearchFilters
          className={className}
          classOnly={search.classOnly}
          onClassOnlyChange={search.setClassOnly}
          onSlotChange={search.setSlot}
          slot={search.slot}
        />
        <Text style={mutedStyle}>{list.status === "loading" ? COMPARE_COPY.searchStatusLoading : count}</Text>
        {list.status === "loading" ? <CompareSearchSkeleton /> : null}
        {list.status === "error" ? (
          <View style={{ gap: spacing.md }}>
            <SectionError isRetrying={list.retrying} message={COMPARE_COPY.listLoadError} onRetry={list.retry} retryLabel={COMPARE_MESSAGES.retry} retryingLabel={COMPARE_MESSAGES.retrying} />
            <LoadingButton onPress={onPasteText} variant="secondary">
              {COMPARE_MESSAGES.pasteInstead}
            </LoadingButton>
          </View>
        ) : null}
        {ready ? (
          <>
            {notices.map((notice) => (
              <Text key={notice} style={textStyle}>
                {notice}
              </Text>
            ))}
            {hiddenByClass > 0 ? (
              <View style={{ gap: spacing.xs }}>
                <Text style={mutedStyle}>{COMPARE_COPY.hiddenByClass(hiddenByClass, className)}</Text>
                <LoadingButton onPress={() => search.setClassOnly(false)} variant="secondary">
                  {COMPARE_COPY.showHidden}
                </LoadingButton>
              </View>
            ) : null}
            {search.hiddenByFilters > 0 ? (
              <LoadingButton onPress={search.clearFilters} variant="secondary">
                {COMPARE_COPY.clearFilters(search.hiddenByFilters)}
              </LoadingButton>
            ) : null}
            {search.shown.map((item) => (
              <CompareSearchRow key={item.id} icons={icons.status === "ready" ? icons.data : null} item={item} onPick={onPick} showId={search.ambiguousIds.has(item.id)} />
            ))}
            {search.remaining > 0 ? (
              <LoadingButton onPress={search.showMore} variant="secondary">
                {COMPARE_COPY.showMore(search.remaining)}
              </LoadingButton>
            ) : null}
          </>
        ) : null}
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
