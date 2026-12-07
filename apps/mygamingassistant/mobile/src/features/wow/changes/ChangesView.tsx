import { CHANGE_INDEX } from "@mygamingassistant/api-client/wow/data/changes/changeIndex";
import { CHANGES_COPY, changesNote } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { useChangeFeed } from "@mygamingassistant/api-client/wow/hooks/useChangeFeed";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { changeCountText } from "@mygamingassistant/api-client/wow/lib/changes/changeCountText";
import { filterChanges } from "@mygamingassistant/api-client/wow/lib/changes/filterChanges";
import { loadChangeRows } from "@mygamingassistant/api-client/wow/lib/changes/loadChangeRows";
import type { ChangeEntry } from "@mygamingassistant/api-client/wow/types/changes/changeEntry";
import type { ChangeFilters } from "@mygamingassistant/api-client/wow/types/changes/changeFilters";
import { SearchField, useAnnouncement, useTheme } from "@platform/mobile";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Keyboard, View } from "react-native";
import {
  CHANGE_COUNT_ANNOUNCE_DELAY_MS,
  CHANGES_LIST_WINDOW,
  CHANGES_TEST_ID,
  CHANGES_TEST_IDS,
} from "../../../constants/wowChanges";
import { changeFilterChips } from "../../../utils/changeFilterChips";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenFooter from "../shared/WowScreenFooter";
import ChangeCard from "./ChangeCard";
import ChangeCategoryChips from "./ChangeCategoryChips";
import ChangeFilterBar from "./ChangeFilterBar";
import ChangeFiltersSheet from "./ChangeFiltersSheet";
import ChangesCount from "./ChangesCount";
import ChangesEmpty from "./ChangesEmpty";

interface ChangesViewProps {
  filters: ChangeFilters;
  onChange: (patch: Partial<ChangeFilters>) => void;
  /** The search words on the screen: a link's search only starts them off. */
  text: string;
  onTextChange: (text: string) => void;
}

/**
 * The category chips, search, filters and note, always in view: they are read from the bundled index, so only the rows below
 * them wait for the category's data (a loading outline, or a retry in place if it can't load).
 */
export default function ChangesView({ filters, onChange, text, onTextChange }: ChangesViewProps) {
  const { colors, spacing } = useTheme();
  const state = useChangeFeed(filters.category, loadChangeRows);
  const icons = useWowIconFile();
  const listRef = useRef<FlatList<ChangeEntry>>(null);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  // The count is read out for what the reader changed, not when the screen opens.
  const [hasInteracted, setHasInteracted] = useState(false);
  // The field takes each letter at once; the cards follow when there's time.
  const searched = useDeferredValue(text);
  const applied = useDeferredValue(filters);
  const entries = useMemo(
    () => (state.status === "ready" ? filterChanges(state.entries, { ...applied, category: filters.category, query: searched }, CHANGE_INDEX.build) : []),
    [state, applied, filters.category, searched],
  );
  const hasFilters = changeFilterChips(filters).length > 0;
  const count = state.status === "ready" ? changeCountText(entries.length) : undefined;
  // Read out once the typing stops, not at every letter.
  // A count that changes before the delay (a category still loading, the next letter) is never read.
  useAnnouncement(hasInteracted ? count : undefined, "polite", { delayMs: CHANGE_COUNT_ANNOUNCE_DELAY_MS });
  const clearLabel = clearSearchLabel(text.trim() !== "", hasFilters);

  // A new category starts from its top, not where the last one was scrolled to.
  const shownCategory = useRef(filters.category);
  useEffect(() => {
    if (shownCategory.current === filters.category) return;
    shownCategory.current = filters.category;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filters.category]);

  function change(patch: Partial<ChangeFilters>) {
    setHasInteracted(true);
    onChange(patch);
  }

  function changeText(next: string) {
    setHasInteracted(true);
    onTextChange(next);
  }

  function openFilters() {
    // Left up, the search field's keyboard comes back over the screen when the sheet closes (Android).
    Keyboard.dismiss();
    setIsFiltersOpen(true);
  }

  /** Drops what the button names: the search words (the link's search too: it is told once, and cleared on purpose), the filters in use, or both. */
  function clearAll() {
    if (text.trim() !== "") changeText("");
    change({ ...(text.trim() !== "" ? { query: "" } : {}), ...(hasFilters ? { classId: null, sinceLastBuild: false } : {}) });
  }

  function clearSearch() {
    changeText("");
    change({ query: "" });
  }

  const noteParagraphs = useMemo(() => {
    const { intro, points } = changesNote(CHANGE_INDEX);
    return [[intro], ...points.map((point) => [`• ${point}`])];
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Outside the list, so the main switch stays in view however far down the rows you are. */}
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm }}>
        <ChangeCategoryChips category={filters.category} onPick={(category) => change({ category })} />
      </View>
      <FlatList
        ListEmptyComponent={<ChangesEmpty category={filters.category} clearLabel={clearLabel} onClear={clearAll} state={state} />}
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            <View testID={CHANGES_TEST_IDS.search}>
              <SearchField
                accessibilityLabel={CHANGES_COPY.searchLabel}
                onChangeText={changeText}
                onClear={clearSearch}
                placeholder={CHANGES_COPY.searchPlaceholder}
                value={text}
              />
            </View>
            <ChangeFilterBar filters={filters} onChange={change} onOpenFilters={openFilters} />
            <ChangesCount count={count} isLoading={state.status === "loading"} />
            <AboutPageRow paragraphs={noteParagraphs} title={CHANGES_COPY.noteTitle} />
          </View>
        }
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}
        data={entries}
        ref={listRef}
        removeClippedSubviews
        {...CHANGES_LIST_WINDOW}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(entry) => entry.key}
        renderItem={({ item }) => <ChangeCard entry={item} icons={icons.status === "ready" ? icons.data : null} />}
        style={{ backgroundColor: colors.background }}
        testID={CHANGES_TEST_ID}
      />
      <ChangeFiltersSheet
        filters={filters}
        isOpen={isFiltersOpen}
        onChange={change}
        onClose={() => setIsFiltersOpen(false)}
      />
    </View>
  );
}
