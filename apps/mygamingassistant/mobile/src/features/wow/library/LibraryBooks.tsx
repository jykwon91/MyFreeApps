import { LIBRARY_CHECKLIST_STORAGE_KEY, LIBRARY_EMPTY } from "@mygamingassistant/api-client/wow/data/library/libraryConfig";
import { bookCountText, LIBRARY_LIST_COPY } from "@mygamingassistant/api-client/wow/data/library/libraryCopy";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { stringIdStore } from "@mygamingassistant/api-client/wow/lib/checklists/stringIdStores";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import { filterBooks, itemLevelCounts } from "@mygamingassistant/api-client/wow/lib/library/filterBooks";
import { isDefaultLibraryFilters } from "@mygamingassistant/api-client/wow/lib/library/libraryFilterParams";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { LibraryBook } from "@mygamingassistant/api-client/wow/types/library/libraryBook";
import type { LibraryFilters } from "@mygamingassistant/api-client/wow/types/library/libraryFilters";
import { LoadingButton, SearchField, SwitchRow, useTheme, useToast } from "@platform/mobile";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { CHECKLIST_MESSAGES } from "../../../constants/wowChecklists";
import { LIBRARY_COUNT_ANNOUNCE_DELAY_MS, LIBRARY_MESSAGES, LIBRARY_TEST_IDS } from "../../../constants/wowLibrary";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import ClearTicksButton from "../checklists/ClearTicksButton";
import { useTickAnnouncement } from "../checklists/useTickAnnouncement";
import { useUndoableClear } from "../checklists/useUndoableClear";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import LibraryBookCard from "./LibraryBookCard";
import LibraryLevelChips from "./LibraryLevelChips";

interface LibraryBooksProps {
  books: readonly LibraryBook[];
  icons: WowIconFile | null;
  filters: LibraryFilters;
  onFilters: (patch: Partial<LibraryFilters>) => void;
  /** Takes off every filter in the route (the level, "Hide found" and a link's search). */
  onResetFilters: () => void;
  /** The search words on the screen: a link's search only starts them off, and what is typed is never written back. */
  text: string;
  onTextChange: (text: string) => void;
}

/** The books under their heading: search, item-level chips, "Hide found", the count with Clear found, then a card per book. */
export default function LibraryBooks({ books, icons, filters, onFilters, onResetFilters, text, onTextChange }: LibraryBooksProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const checklist = useChecklist(LIBRARY_CHECKLIST_STORAGE_KEY);
  const { checked } = checklist;
  const announceTick = useTickAnnouncement();
  // The count is read out for what the reader changed, not when the screen opens.
  const [hasInteracted, setHasInteracted] = useState(false);

  const ids = useMemo(() => books.map((book) => String(book.id)), [books]);
  const searched = useDeferredValue(text);
  const applied = useMemo(() => ({ ...filters, query: searched }), [filters, searched]);
  const shown = useMemo(() => filterBooks(books, applied, checked), [books, applied, checked]);
  const levels = useMemo(() => itemLevelCounts(books, applied, checked), [books, applied, checked]);
  // Ticks for ids the data no longer has stay saved but are never counted.
  const foundCount = checkedCount(ids, checked);
  const clearFound = useUndoableClear(checklist, ids, LIBRARY_LIST_COPY.cleared);

  const hasQuery = text.trim() !== "";
  const hasFilters = !isDefaultLibraryFilters({ ...filters, query: "" });
  const onlyFoundHidden = filters.hideFound && filterBooks(books, { ...applied, hideFound: false }, checked).length > 0;
  // Read out for a change of search or filter only: a tick that takes a book off the list says so itself.
  const filtersKey = `${applied.query}|${applied.itemLevel}|${applied.hideFound}`;
  const [announced, setAnnounced] = useState({ key: filtersKey, count: shown.length });
  if (announced.key !== filtersKey) setAnnounced({ key: filtersKey, count: shown.length });
  const announceCount = useTickAnnouncement(LIBRARY_COUNT_ANNOUNCE_DELAY_MS);
  useEffect(() => {
    if (hasInteracted) announceCount(bookCountText(announced.count));
  }, [announced, hasInteracted, announceCount]);

  function change(patch: Partial<LibraryFilters>) {
    setHasInteracted(true);
    onFilters(patch);
  }

  function changeText(next: string) {
    setHasInteracted(true);
    onTextChange(next);
  }

  /** Drops what the button names: the search words (the link's too), the filters in use, or both. */
  function clearAll() {
    setHasInteracted(true);
    if (hasQuery) onTextChange("");
    onResetFilters();
  }

  const toggleFound = useCallback(
    (book: LibraryBook) => {
      // What the saved list says now, not what this render drew: two quick taps each see the other.
      const store = stringIdStore(LIBRARY_CHECKLIST_STORAGE_KEY);
      const wasFound = store.read().has(String(book.id));
      const undo = store.toggle(String(book.id));
      const found = checkedCount(ids, store.read());
      // The book leaves the list with no other sign: say where it went. The toast is read out itself.
      if (!wasFound && filters.hideFound) {
        showToast(LIBRARY_MESSAGES.hiddenWhenFound(book.name), "success", { label: CHECKLIST_MESSAGES.undo, accessibilityHint: CHECKLIST_MESSAGES.undoHint, onPress: undo });
      } else {
        announceTick(wasFound ? LIBRARY_MESSAGES.unticked(book.name, found, ids.length) : LIBRARY_MESSAGES.ticked(book.name, found, ids.length));
      }
    },
    [announceTick, filters.hideFound, ids, showToast],
  );

  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {LIBRARY_LIST_COPY.heading}
      </Text>
      <View testID={LIBRARY_TEST_IDS.search}>
        <SearchField
          accessibilityLabel={LIBRARY_MESSAGES.searchLabel}
          onChangeText={changeText}
          onClear={() => {
            changeText("");
            change({ query: "" });
          }}
          placeholder={LIBRARY_MESSAGES.searchPlaceholder}
          value={text}
        />
      </View>
      {/* Edge to edge: the row slides under the screen's padding. */}
      <View style={{ marginHorizontal: -spacing.lg }}>
        <LibraryLevelChips levels={levels} onChange={(itemLevel) => change({ itemLevel })} value={filters.itemLevel} />
      </View>
      <View testID={LIBRARY_TEST_IDS.hideFound}>
        <SwitchRow label={LIBRARY_MESSAGES.hideFound} onValueChange={(hideFound) => change({ hideFound })} value={filters.hideFound} />
      </View>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={LIBRARY_TEST_IDS.count}>
        {LIBRARY_LIST_COPY.count(shown.length, foundCount, books.length)}
      </Text>
      {foundCount > 0 ? <ClearTicksButton label={LIBRARY_LIST_COPY.clear} onPress={clearFound} /> : null}
      {shown.length > 0 ? (
        shown.map((book) => <LibraryBookCard book={book} icons={icons} isFound={checked.has(String(book.id))} key={book.id} onToggle={toggleFound} />)
      ) : onlyFoundHidden ? (
        <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{LIBRARY_EMPTY.allFound}</Text>
          <LoadingButton onPress={() => change({ hideFound: false })} variant="secondary">
            {LIBRARY_MESSAGES.showFound}
          </LoadingButton>
        </View>
      ) : (
        <ListEmptyWithClear clearLabel={clearSearchLabel(hasQuery, hasFilters)} message={LIBRARY_EMPTY.filtered} onClear={clearAll} />
      )}
    </View>
  );
}
