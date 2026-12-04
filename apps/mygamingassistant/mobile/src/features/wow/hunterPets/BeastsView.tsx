import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { HUNTER_PETS_COPY, hunterPetsNoteParagraphs } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { HUNTER_PETS_EMPTY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { filterBeasts } from "@mygamingassistant/api-client/wow/lib/hunterPets/filterBeasts";
import type { BeastSort } from "@mygamingassistant/api-client/wow/types/hunterPets/beastSort";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import type { HunterPetsData } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterPetsData";
import { ListSeparator, LoadingButton, SearchField, useAnnouncement, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { FlatList, Text, View } from "react-native";
import { BEAST_COUNT_ANNOUNCE_DELAY_MS, PET_MESSAGES } from "../../../constants/wowHunterPets";
import { countSeenBeasts } from "@mygamingassistant/api-client/wow/lib/hunterPets/countSeenBeasts";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenFooter from "../shared/WowScreenFooter";
import BeastItem from "./BeastItem";
import FamilyField from "./FamilyField";
import SortField from "./SortField";

interface BeastsViewProps {
  data: HunterPetsData;
  family: HunterFamily | null;
  sort: BeastSort;
  query: string;
  onQueryChange: (query: string) => void;
  onFamilyChange: (slug: string | null) => void;
  onSortChange: (sort: BeastSort) => void;
  /** Drops the search words and the family. */
  onClear: () => void;
}

/** The tamable beasts: search, family and sort, then every match in one list. */
export default function BeastsView({ data, family, sort, query, onQueryChange, onFamilyChange, onSortChange, onClear }: BeastsViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const matches = useMemo(
    () => filterBeasts(data.beasts, data.families, { family: family?.slug ?? null, query, sort }),
    [data, family, query, sort],
  );
  const familyNames = useMemo(() => new Map(data.families.map((each) => [each.id, each.name])), [data.families]);
  const count = HUNTER_PETS_COPY.beastCount(matches.length, data.beasts.length);
  // Read out once the typing stops, not at every letter.
  useAnnouncement(useDebouncedValue(count, BEAST_COUNT_ANNOUNCE_DELAY_MS), "polite", { onChangeOnly: true });

  return (
    <FlatList
      ItemSeparatorComponent={ListSeparator}
      ListEmptyComponent={
        <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{HUNTER_PETS_EMPTY.noBeasts}</Text>
          <LoadingButton onPress={onClear} variant="secondary">
            {PET_MESSAGES.clearSearchAndFamily}
          </LoadingButton>
        </View>
      }
      ListFooterComponent={
        <View style={{ paddingTop: spacing.lg }}>
          <WowScreenFooter />
        </View>
      }
      ListHeaderComponent={
        <View style={{ gap: spacing.md }}>
          <SearchField
            accessibilityLabel={HUNTER_PETS_COPY.searchLabel}
            onChangeText={onQueryChange}
            onClear={() => onQueryChange("")}
            placeholder={HUNTER_PETS_COPY.searchPlaceholder}
            value={query}
          />
          <FamilyField families={data.families} family={family} onChange={onFamilyChange} />
          <SortField onChange={onSortChange} sort={sort} />
          {/* Up here: below hundreds of beasts it would never be found. */}
          <AboutPageRow paragraphs={hunterPetsNoteParagraphs(countSeenBeasts(data.beasts))} title={HUNTER_PETS_COPY.noteTitle} />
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
  );
}
