import { QUESTS_COPY, QUESTS_NOTE } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";
import { filterQuests } from "@mygamingassistant/api-client/wow/lib/quests/filterQuests";
import { listableQuests } from "@mygamingassistant/api-client/wow/lib/quests/listableQuests";
import { DEFAULT_QUEST_FILTER } from "@mygamingassistant/api-client/wow/lib/quests/questFilterParams";
import type { QuestFilter } from "@mygamingassistant/api-client/wow/types/quests/questFilter";
import type { QuestList } from "@mygamingassistant/api-client/wow/types/quests/questList";
import { ListSeparator, SearchField, useTheme } from "@platform/mobile";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { FlatList, Keyboard, Text, View } from "react-native";
import { ITEMS_LIST_WINDOW } from "../../../constants/wowItems";
import { QUESTS_COUNT_ANNOUNCE_DELAY_MS, questsNoteParagraphs, QUESTS_TEST_ID, QUESTS_TEST_IDS } from "../../../constants/wowQuests";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { clearSearchLabel } from "../../../utils/clearSearchLabel";
import { questFilterBarChips } from "../../../utils/questFilterBarChips";
import { useFilterCountAnnouncement } from "../checklists/useFilterCountAnnouncement";
import AboutPageRow from "../shared/AboutPageRow";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import WowScreenFooter from "../shared/WowScreenFooter";
import QuestFilterBar from "./QuestFilterBar";
import QuestFiltersSheet from "./QuestFiltersSheet";
import QuestRow from "./QuestRow";
import QuestZoneRow from "./QuestZoneRow";

interface QuestsListProps {
  data: QuestList;
  filter: QuestFilter;
  onFilter: (patch: Partial<QuestFilter>) => void;
}

/**
 * The loaded screen, a windowed list so thousands of quests are never all mounted. Above the quests: the search, the zone, the
 * filters, the count and the About row. The search a link carries starts the field and is never written back as it is typed.
 */
export default function QuestsList({ data, filter, onFilter }: QuestsListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { index, seenIds } = data;
  const [text, setText] = useLinkedQuery(filter.q);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  // The count is read out for what the reader changed, not when the screen opens or the sheet does.
  const [hasInteracted, setHasInteracted] = useState(false);
  // The field takes each letter at once; the thousands of rows follow when there's time.
  const searched = useDeferredValue(text);
  // A linked zone the list has no quests in names nothing to filter by: it reads as "All zones" here and in the filtering.
  const zoneNames = useMemo(() => new Map(index.zones), [index.zones]);
  const known = useMemo(() => ({ ...filter, zoneId: filter.zoneId !== null && zoneNames.has(filter.zoneId) ? filter.zoneId : null }), [filter, zoneNames]);
  const deferred = useDeferredValue(known);

  const listable = useMemo(() => listableQuests(index.entries), [index.entries]);
  const unnamedCount = index.entries.length - listable.length;
  const shown = useMemo(() => filterQuests(listable, { ...deferred, q: searched }, seenIds), [listable, deferred, searched, seenIds]);
  const count = QUESTS_COPY.count(shown.length, listable.length);
  const hasFilters = questFilterBarChips(filter).length > 0 || known.zoneId !== null;
  // Keyed by what the count was worked out from (the deferred values), so the words read out are the ones for the key.
  useFilterCountAnnouncement(JSON.stringify([searched.trim(), { ...deferred, q: "" }]), count, QUESTS_COUNT_ANNOUNCE_DELAY_MS, hasInteracted);

  const change = useCallback(
    (patch: Partial<QuestFilter>) => {
      setHasInteracted(true);
      onFilter(patch);
    },
    [onFilter],
  );

  function type(next: string) {
    setHasInteracted(true);
    setText(next);
  }

  function openFilters() {
    Keyboard.dismiss();
    setIsFiltersOpen(true);
  }

  /** Drops the search words, the zone and the filters, a link's search too: it is told once, and cleared on purpose. */
  function clearAll() {
    setHasInteracted(true);
    setText("");
    onFilter(DEFAULT_QUEST_FILTER);
  }

  function clearSearch() {
    setHasInteracted(true);
    setText("");
    onFilter({ q: "" });
  }

  const rowState = useMemo(() => ({ seenIds, zoneNames }), [seenIds, zoneNames]);

  return (
    <>
      <FlatList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={<ListEmptyWithClear clearLabel={clearSearchLabel(text.trim() !== "", hasFilters)} message={QUESTS_COPY.empty} onClear={clearAll} />}
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
            <AboutPageRow paragraphs={questsNoteParagraphs(unnamedCount > 0 ? QUESTS_COPY.unnamedNote(unnamedCount) : null)} title={QUESTS_NOTE.summary} />
            <View testID={QUESTS_TEST_IDS.search}>
              <SearchField
                accessibilityLabel={QUESTS_COPY.searchLabel}
                onChangeText={type}
                onClear={clearSearch}
                placeholder={QUESTS_COPY.searchPlaceholder}
                value={text}
              />
            </View>
            <QuestZoneRow onChange={(zoneId) => change({ zoneId })} zoneId={known.zoneId} zones={index.zones} />
            <QuestFilterBar filter={filter} onChange={change} onOpenFilters={openFilters} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={QUESTS_TEST_IDS.count}>
              {count}
            </Text>
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg }}
        data={shown}
        extraData={rowState}
        removeClippedSubviews
        {...ITEMS_LIST_WINDOW}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(quest) => String(quest.id)}
        renderItem={({ item }) => <QuestRow isSeen={seenIds.has(item.id)} quest={item} zoneName={item.zoneId === null ? null : (zoneNames.get(item.zoneId) ?? null)} />}
        style={{ backgroundColor: colors.background }}
        testID={QUESTS_TEST_ID}
      />
      <QuestFiltersSheet
        filter={filter}
        isOpen={isFiltersOpen}
        onChange={change}
        onClose={() => setIsFiltersOpen(false)}
        seenCount={index.counts.seenInGame}
      />
    </>
  );
}
