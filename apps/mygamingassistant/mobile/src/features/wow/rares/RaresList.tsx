import { RARES_CHECKLIST_STORAGE_KEY, RARES_EMPTY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { RARES_LIST_COPY, RARES_NOTE } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import { stringIdStore } from "@mygamingassistant/api-client/wow/lib/checklists/stringIdStores";
import { filterRares } from "@mygamingassistant/api-client/wow/lib/rares/filterRares";
import { isDefaultRareFilters } from "@mygamingassistant/api-client/wow/lib/rares/rareFilterParams";
import type { Rare } from "@mygamingassistant/api-client/wow/types/rares/rare";
import type { RareFilters } from "@mygamingassistant/api-client/wow/types/rares/rareFilters";
import type { RaresData } from "@mygamingassistant/api-client/wow/types/rares/raresData";
import { ListSeparator, useTheme } from "@platform/mobile";
import { useCallback, useMemo, useState } from "react";
import { FlatList, Keyboard, Text, View } from "react-native";
import { raresNoteParagraphs, RARES_COUNT_ANNOUNCE_DELAY_MS, RARES_MESSAGES, RARES_TEST_ID, RARES_TEST_IDS } from "../../../constants/wowRares";
import { ITEMS_LIST_WINDOW } from "../../../constants/wowItems";
import ClearTicksButton from "../checklists/ClearTicksButton";
import { useFilterCountAnnouncement } from "../checklists/useFilterCountAnnouncement";
import { useSettledAnnouncement } from "../shared/useSettledAnnouncement";
import { useUndoableClear } from "../checklists/useUndoableClear";
import AboutPageRow from "../shared/AboutPageRow";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import UseCharacterReset from "../shared/UseCharacterReset";
import WowScreenFooter from "../shared/WowScreenFooter";
import RareCard from "./RareCard";
import RareFilterBar from "./RareFilterBar";
import RareFiltersSheet from "./RareFiltersSheet";
import RareZoneRow from "./RareZoneRow";
import TargetMacrosRow from "./TargetMacrosRow";

interface RaresListProps {
  data: RaresData;
  filters: RareFilters;
  onFilters: (patch: Partial<RareFilters>) => void;
  onResetFilters: () => void;
}

/**
 * The loaded screen, a windowed list so 337 cards are never all mounted. Above the cards: the About row, the character note, the zone,
 * the filters, the macros, a count with Clear seen / killed.
 */
export default function RaresList({ data, filters, onFilters, onResetFilters }: RaresListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [{ level }] = usePlayerSettings();
  const characterDefault = useCharacterReset();
  const icons = useWowIconFile();
  const iconFile = icons.status === "ready" ? icons.data : null;
  const checklist = useChecklist(RARES_CHECKLIST_STORAGE_KEY);
  const announceTick = useSettledAnnouncement();
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  // The count is read out for what the reader changed, not when the screen opens or the sheet does.
  const [hasInteracted, setHasInteracted] = useState(false);

  const ids = useMemo(() => data.rares.map((rare) => String(rare.id)), [data.rares]);
  const shown = useMemo(() => filterRares(data.rares, filters, level), [data.rares, filters, level]);
  // Ticks for ids the data no longer has stay saved but are never counted.
  const seenCount = checkedCount(ids, checklist.checked);
  const clearSeen = useUndoableClear(checklist, ids, RARES_LIST_COPY.cleared);
  const hasFilters = !isDefaultRareFilters(filters);
  const confirmed = useMemo(() => data.rares.filter((rare) => rare.seenOn !== null).length, [data.rares]);
  // Your level only shapes the list while "Fits my level" is on.
  const filtersKey = JSON.stringify([filters, filters.fitsMyLevel ? level : null]);
  useFilterCountAnnouncement(filtersKey, RARES_LIST_COPY.shown(shown.length), RARES_COUNT_ANNOUNCE_DELAY_MS, hasInteracted);
  // What the rows draw from besides their rare: a change here redraws them.
  const rowState = useMemo(() => ({ checked: checklist.checked, iconFile }), [checklist.checked, iconFile]);

  function change(patch: Partial<RareFilters>) {
    setHasInteracted(true);
    onFilters(patch);
  }

  function openFilters() {
    Keyboard.dismiss();
    setIsFiltersOpen(true);
  }

  const toggleSeen = useCallback(
    (rare: Rare) => {
      // What the saved list says now, not what this render drew: two quick taps each see the other.
      const store = stringIdStore(RARES_CHECKLIST_STORAGE_KEY);
      const wasSeen = store.read().has(String(rare.id));
      store.toggle(String(rare.id));
      const seen = checkedCount(ids, store.read());
      announceTick(wasSeen ? RARES_MESSAGES.unticked(rare.name, seen) : RARES_MESSAGES.ticked(rare.name, seen));
    },
    [announceTick, ids],
  );

  return (
    <>
      <FlatList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={
          <ListEmptyWithClear
            clearLabel={hasFilters ? RARES_LIST_COPY.resetFilters : null}
            message={RARES_EMPTY.filtered}
            onClear={() => {
              setHasInteracted(true);
              onResetFilters();
            }}
          />
        }
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
            <AboutPageRow paragraphs={raresNoteParagraphs(confirmed)} title={RARES_NOTE.summary} />
            <UseCharacterReset state={characterDefault} />
            <RareZoneRow filters={filters} onChange={change} zones={data.zones} />
            <RareFilterBar filters={filters} onChange={change} onOpenFilters={openFilters} playerLevel={level} />
            {filters.fitsMyLevel && level === null ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RARES_EMPTY.noLevel}</Text> : null}
            <TargetMacrosRow rares={shown} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={RARES_TEST_IDS.count}>
              {RARES_LIST_COPY.count(shown.length, seenCount)}
            </Text>
            {seenCount > 0 ? <ClearTicksButton label={RARES_LIST_COPY.clear} onPress={clearSeen} /> : null}
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg }}
        data={shown}
        extraData={rowState}
        removeClippedSubviews
        {...ITEMS_LIST_WINDOW}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(rare) => String(rare.id)}
        renderItem={({ item }) => <RareCard icons={iconFile} isSeen={checklist.checked.has(String(item.id))} onToggle={toggleSeen} rare={item} />}
        style={{ backgroundColor: colors.background }}
        testID={RARES_TEST_ID}
      />
      <RareFiltersSheet
        filters={filters}
        isOpen={isFiltersOpen}
        onChange={change}
        onClose={() => setIsFiltersOpen(false)}
        onLevelCommitted={() => setHasInteracted(true)}
      />
    </>
  );
}
