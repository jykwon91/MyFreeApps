import { RARES_CHECKLIST_STORAGE_KEY, RARES_EMPTY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { RARES_LIST_COPY } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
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
import { useTheme } from "@platform/mobile";
import { useCallback, useMemo, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { RARES_COUNT_ANNOUNCE_DELAY_MS, RARES_MESSAGES, RARES_TEST_IDS } from "../../../constants/wowRares";
import ClearTicksButton from "../checklists/ClearTicksButton";
import { useFilterCountAnnouncement } from "../checklists/useFilterCountAnnouncement";
import { useTickAnnouncement } from "../checklists/useTickAnnouncement";
import { useUndoableClear } from "../checklists/useUndoableClear";
import CappedList from "../shared/CappedList";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import UseCharacterReset from "../shared/UseCharacterReset";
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

/** The loaded list: the character note, the zone, the filters, the macros, a count with Clear seen / killed, then a card per rare. */
export default function RaresList({ data, filters, onFilters, onResetFilters }: RaresListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [{ level }] = usePlayerSettings();
  const characterDefault = useCharacterReset();
  const icons = useWowIconFile();
  const checklist = useChecklist(RARES_CHECKLIST_STORAGE_KEY);
  const announceTick = useTickAnnouncement();
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  // The count is read out for what the reader changed, not when the screen opens.
  const [hasInteracted, setHasInteracted] = useState(false);

  const ids = useMemo(() => data.rares.map((rare) => String(rare.id)), [data.rares]);
  const shown = useMemo(() => filterRares(data.rares, filters, level), [data.rares, filters, level]);
  // Ticks for ids the data no longer has stay saved but are never counted.
  const seenCount = checkedCount(ids, checklist.checked);
  const clearSeen = useUndoableClear(checklist, ids, RARES_LIST_COPY.cleared);
  const hasFilters = !isDefaultRareFilters(filters);

  useFilterCountAnnouncement(JSON.stringify([filters, level]), RARES_LIST_COPY.shown(shown.length), RARES_COUNT_ANNOUNCE_DELAY_MS, hasInteracted);

  function change(patch: Partial<RareFilters>) {
    setHasInteracted(true);
    onFilters(patch);
  }

  function openFilters() {
    // Your level is set in the sheet, outside change(): opening it counts, so the count that follows is read out.
    setHasInteracted(true);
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
    <View style={{ gap: spacing.md }}>
      <UseCharacterReset state={characterDefault} />
      <RareZoneRow filters={filters} onChange={change} zones={data.zones} />
      <RareFilterBar filters={filters} onChange={change} onOpenFilters={openFilters} playerLevel={level} />
      {filters.fitsMyLevel && level === null ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RARES_EMPTY.noLevel}</Text> : null}
      <TargetMacrosRow rares={shown} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={RARES_TEST_IDS.count}>
        {RARES_LIST_COPY.count(shown.length, seenCount)}
      </Text>
      {seenCount > 0 ? <ClearTicksButton label={RARES_LIST_COPY.clear} onPress={clearSeen} /> : null}
      {shown.length > 0 ? (
        <CappedList
          items={shown}
          keyOf={(rare) => rare.id}
          noun="rares"
          renderItem={(rare) => <RareCard icons={icons.status === "ready" ? icons.data : null} isSeen={checklist.checked.has(String(rare.id))} onToggle={toggleSeen} rare={rare} />}
        />
      ) : (
        <ListEmptyWithClear clearLabel={hasFilters ? RARES_LIST_COPY.resetFilters : null} message={RARES_EMPTY.filtered} onClear={() => { setHasInteracted(true); onResetFilters(); }} />
      )}
      <RareFiltersSheet filters={filters} isOpen={isFiltersOpen} onChange={change} onClose={() => setIsFiltersOpen(false)} />
    </View>
  );
}
