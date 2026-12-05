import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { HUNTER_PETS_EMPTY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { filterBeasts } from "@mygamingassistant/api-client/wow/lib/hunterPets/filterBeasts";
import type { BeastFilters } from "@mygamingassistant/api-client/wow/types/hunterPets/beastFilters";
import type { BeastSort } from "@mygamingassistant/api-client/wow/types/hunterPets/beastSort";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import type { HunterPetsData } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterPetsData";
import { LoadingButton, SearchField, useAnnouncement, useTheme } from "@platform/mobile";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { BEAST_COUNT_ANNOUNCE_DELAY_MS } from "../../../constants/wowHunterPets";
import { clearBeastsLabel } from "../../../utils/clearBeastsLabel";
import { petsViewHeading } from "../../../utils/petsViewHeading";
import WowScreenFooter from "../shared/WowScreenFooter";
import BeastFilterBar from "./BeastFilterBar";
import BeastFiltersSheet from "./BeastFiltersSheet";
import BeastItem from "./BeastItem";
import HunterPetsAbout from "./HunterPetsAbout";
import PetViewHeading from "./PetViewHeading";

interface BeastsViewProps {
  data: HunterPetsData;
  family: HunterFamily | null;
  sort: BeastSort;
  query: string;
  onQueryChange: (query: string) => void;
  onFiltersChange: (patch: Partial<BeastFilters>) => void;
  /** Drops the search words and the family. */
  onClear: () => void;
}

/** The tamable beasts: search and filters, then every match in one list. */
export default function BeastsView({ data, family, sort, query, onQueryChange, onFiltersChange, onClear }: BeastsViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // The field takes each letter at once; the hundreds of rows follow when there's time.
  const searched = useDeferredValue(query);
  const matches = useMemo(
    () => filterBeasts(data.beasts, data.families, { family: family?.slug ?? null, query: searched, sort }),
    [data, family, searched, sort],
  );
  const clearLabel = clearBeastsLabel(query.trim() !== "", family !== null);
  const familyNames = useMemo(() => new Map(data.families.map((each) => [each.id, each.name])), [data.families]);
  const count = HUNTER_PETS_COPY.beastCount(matches.length, data.beasts.length);
  // Read out once the typing stops, not at every letter.
  useAnnouncement(useDebouncedValue(count, BEAST_COUNT_ANNOUNCE_DELAY_MS), "polite", { onChangeOnly: true });

  return (
    <>
      <FlatList
        ListEmptyComponent={
          <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{HUNTER_PETS_EMPTY.noBeasts}</Text>
            {clearLabel ? (
              <LoadingButton onPress={onClear} variant="secondary">
                {clearLabel}
              </LoadingButton>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View style={{ paddingTop: spacing.lg }}>
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <PetViewHeading title={petsViewHeading("beasts", null)} />
            <SearchField
              accessibilityLabel={HUNTER_PETS_COPY.searchLabel}
              onChangeText={onQueryChange}
              onClear={() => onQueryChange("")}
              placeholder={HUNTER_PETS_COPY.searchPlaceholder}
              value={query}
            />
            <BeastFilterBar family={family} onChange={onFiltersChange} onOpenSheet={() => setIsSheetOpen(true)} sort={sort} />
            {/* Up here: below hundreds of beasts it would never be found. */}
            <HunterPetsAbout beasts={data.beasts} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{count}</Text>
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg }}
        data={matches}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(beast) => String(beast.id)}
        renderItem={({ item }) => <BeastItem beast={item} familyName={family ? null : (familyNames.get(item.familyId) ?? null)} />}
        style={{ backgroundColor: colors.background }}
        testID="pet-beasts"
      />
      <BeastFiltersSheet
        families={data.families}
        family={family}
        isOpen={isSheetOpen}
        onChange={onFiltersChange}
        onClose={() => setIsSheetOpen(false)}
        sort={sort}
      />
    </>
  );
}
