import { RACES_COPY, RACES_NOTE_PARAGRAPHS } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { RACE_FACTION_LABEL, RACE_FACTION_ORDER, RACES_PAGE_PATH, RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { useRaceFilters } from "@mygamingassistant/api-client/wow/hooks/useRaceFilters";
import { filterRaces, raceFilterCounts, shownRacialCount } from "@mygamingassistant/api-client/wow/lib/races/filterRaces";
import type { Race } from "@mygamingassistant/api-client/wow/types/races/race";
import { ListSeparator, LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { SectionList, Text, View } from "react-native";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenFooter from "../shared/WowScreenFooter";
import RaceFilterBar from "./RaceFilterBar";
import RaceFiltersSheet from "./RaceFiltersSheet";
import RaceRow from "./RaceRow";

interface RacesListProps {
  races: readonly Race[];
  testID: string;
}

/** The filters, how many races and racials they keep, the races by faction, and where it all comes from. */
export default function RacesList({ races, testID }: RacesListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  const { filters, update, reset } = useRaceFilters();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const shown = useMemo(() => filterRaces(races, filters), [races, filters]);
  const counts = useMemo(() => raceFilterCounts(races, filters), [races, filters]);
  const sections = RACE_FACTION_ORDER.map((faction) => ({ faction, data: shown.filter((race) => race.faction === faction) })).filter(
    (section) => section.data.length > 0,
  );
  const count = `${RACES_COPY.raceCount(shown.length)} · ${RACES_COPY.racialCount(shownRacialCount(shown))}`;
  useAnnouncement(count, "polite", { onChangeOnly: true });

  return (
    <>
      <SectionList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={
          <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RACES_TEXT.emptyFiltered}</Text>
            <LoadingButton onPress={reset} variant="secondary">
              {RACES_COPY.resetFilters}
            </LoadingButton>
          </View>
        }
        ListFooterComponent={
          <View style={{ gap: spacing.lg, paddingTop: spacing.lg }}>
            <AboutPageRow paragraphs={RACES_NOTE_PARAGRAPHS} title={RACES_COPY.noteTitle} />
            <WowScreenFooter />
          </View>
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <RaceFilterBar counts={counts} filters={filters} onChange={update} onOpenSheet={() => setIsSheetOpen(true)} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{count}</Text>
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg }}
        // Every race at once: there are only ten, and the footer below them must always be there.
        initialNumToRender={races.length + 2 * RACE_FACTION_ORDER.length}
        keyExtractor={(race) => race.slug}
        renderItem={({ item }) => <RaceRow filters={filters} onPress={() => router.push(`${RACES_PAGE_PATH}/${item.slug}` as Href)} race={item} />}
        renderSectionHeader={({ section }) => (
          <Text
            accessibilityRole="header"
            style={{ backgroundColor: colors.background, color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "700", paddingTop: spacing.lg }}
          >
            {RACE_FACTION_LABEL[section.faction]}
          </Text>
        )}
        sections={sections}
        style={{ backgroundColor: colors.background }}
        testID={testID}
      />
      <RaceFiltersSheet counts={counts} filters={filters} isOpen={isSheetOpen} onChange={update} onClose={() => setIsSheetOpen(false)} />
    </>
  );
}
