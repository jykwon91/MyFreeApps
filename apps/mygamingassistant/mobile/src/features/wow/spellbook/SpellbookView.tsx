import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { filterSpells } from "@mygamingassistant/api-client/wow/lib/spellbook/filterSpells";
import { spellsByTab } from "@mygamingassistant/api-client/wow/lib/spellbook/spellsByTab";
import type { SpellbookClass } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookClass";
import type { SpellbookFilters } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilters";
import { LoadingButton, SearchField, useAnnouncement, useTheme } from "@platform/mobile";
import { useDeferredValue, useMemo, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { SPELL_COUNT_ANNOUNCE_DELAY_MS, SPELLBOOK_MESSAGES, SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import SpellbookAbout from "./SpellbookAbout";
import SpellbookFilterBar from "./SpellbookFilterBar";
import SpellbookFiltersSheet from "./SpellbookFiltersSheet";
import SpellTabSection from "./SpellTabSection";

interface SpellbookViewProps {
  data: SpellbookClass;
  /** The filters in the address. Its search words only start the field off; `query` is what is searched. */
  filters: SpellbookFilters;
  query: string;
  onQueryChange: (query: string) => void;
  onChange: (patch: Partial<SpellbookFilters>) => void;
  /** Drops the filters and the search words. */
  onReset: () => void;
}

/** Search and filters, how many spells they keep, the spells under their spell tab, and where it all comes from. */
export default function SpellbookView({ data, filters, query, onQueryChange, onChange, onReset }: SpellbookViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // A tab this class doesn't have narrows nothing.
  const tab = data.tabs.find((each) => each.id === filters.tab) ?? null;
  // The field takes each letter at once; the cards follow when there's time.
  const searched = useDeferredValue(query);
  const { differentOnly, level } = filters;
  const effective = useMemo(() => ({ tab: tab?.id ?? null, differentOnly, level, query: searched }), [tab, differentOnly, level, searched]);
  const result = useMemo(() => filterSpells(data.spells, effective), [data.spells, effective]);
  const groups = useMemo(() => spellsByTab(data.tabs, result.spells), [data.tabs, result]);
  const count = SPELLBOOK_MESSAGES.spellCount(result.spells.length, data.spells.length);
  // Read out once the typing stops, not at every letter.
  useAnnouncement(useDebouncedValue(count, SPELL_COUNT_ANNOUNCE_DELAY_MS), "polite", { onChangeOnly: true });
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };

  function openSheet() {
    // Left up, the search's keyboard comes back over the results when the sheet closes (Android).
    Keyboard.dismiss();
    setIsSheetOpen(true);
  }

  return (
    <>
      <View testID={SPELLBOOK_TEST_IDS.search}>
        <SearchField
          accessibilityLabel={SPELLBOOK_COPY.searchLabel}
          onChangeText={onQueryChange}
          onClear={() => onQueryChange("")}
          placeholder={SPELLBOOK_COPY.searchPlaceholder}
          value={query}
        />
      </View>
      <SpellbookFilterBar filters={filters} onChange={onChange} onOpenSheet={openSheet} tab={tab} />
      <Text style={note} testID={SPELLBOOK_TEST_IDS.count}>
        {count}
      </Text>
      {level !== null ? <Text style={note}>{SPELLBOOK_COPY.levelNote(level)}</Text> : null}
      {groups.map((group) => (
        <SpellTabSection classId={data.classId} key={group.tab.id} spells={group.spells} tab={group.tab} />
      ))}
      {groups.length === 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{SPELLBOOK_COPY.empty}</Text>
          <LoadingButton onPress={onReset} variant="secondary">
            {SPELLBOOK_COPY.resetFilters}
          </LoadingButton>
        </View>
      ) : null}
      <SpellbookAbout clientBuild={data.clientBuild} />
      <SpellbookFiltersSheet
        filters={filters}
        isOpen={isSheetOpen}
        onChange={onChange}
        onClose={() => setIsSheetOpen(false)}
        result={result}
        tab={tab}
        tabs={data.tabs}
      />
    </>
  );
}
