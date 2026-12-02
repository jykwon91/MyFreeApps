import { useGetGamesQuery, useGetMapDetailQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupsQuery } from "@mygamingassistant/api-client/store/lineupsApi";
import type { Lineup } from "@mygamingassistant/api-client/types/game";
import { EmptyState, ListSeparator, SectionError, StaleDataBanner, useOpenWebsite, useRefresh, useTheme } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { SectionList, View } from "react-native";
import { WEB_BASE_URL } from "../../constants/api";
import { GAMES_MESSAGES, MAP_BOARD_MESSAGES, VALORANT_SLUG } from "../../constants/gameBoard";
import type { MapBoardFilters } from "../../types/MapBoardFilters";
import type { SideFilter } from "../../types/SideFilter";
import { groupLineupsByZone } from "../../utils/lineupOrdering";
import { noLineupsMessage, sideLabel } from "../../utils/lineupLabels";
import { filterLineups, hasActiveFilter, NO_FILTERS, presentAgents, utilityOptions } from "../../utils/mapFilters";
import LineupRow from "./LineupRow";
import LineupRowsSkeleton from "./LineupRowsSkeleton";
import MapBoardHeader from "./MapBoardHeader";
import MapBoardSkeleton from "./MapBoardSkeleton";
import ZoneHeading from "./ZoneHeading";

/**
 * A map and its lineups: the website's /:gameSlug/:mapSlug page. Side and utility narrow the list on the server, as on
 * the website; the agent and the zone narrow what's loaded. The zone chips stand in for tapping a zone on the minimap.
 */
export default function MapDetailScreen() {
  const { colors, spacing } = useTheme();
  const openWebsite = useOpenWebsite();
  const { gameSlug, mapSlug } = useLocalSearchParams<{ gameSlug: string; mapSlug: string }>();
  const [filters, setFilters] = useState<MapBoardFilters>(NO_FILTERS);

  const { data: games } = useGetGamesQuery();
  const game = games?.find((each) => each.slug === gameSlug);
  const isValorant = game?.slug === VALORANT_SLUG;

  const detailQuery = useGetMapDetailQuery({ gameSlug, mapSlug });
  const detail = detailQuery.data;
  const lineupsQuery = useGetLineupsQuery({
    game_slug: gameSlug,
    map_slug: mapSlug,
    side: filters.side === "any" ? undefined : filters.side,
    utility_type_slugs: filters.utilities.length ? filters.utilities.join(",") : undefined,
  });
  // currentData is empty while a changed filter loads, where data would still hold the last filter's lineups.
  const lineups: Lineup[] | undefined = lineupsQuery.currentData;

  const refetchAll = () => Promise.all([detailQuery.refetch(), lineupsQuery.refetch()]);
  const { refresh, refreshControl } = useRefresh(refetchAll, [detailQuery.error, lineupsQuery.error]);

  const agentScoped = useMemo(() => filterLineups(lineups ?? [], { ...filters, zone: null }, isValorant), [lineups, filters, isValorant]);
  const sections = useMemo(
    () => groupLineupsByZone(filterLineups(lineups ?? [], filters, isValorant)).map((group) => ({ ...group, data: group.lineups })),
    [lineups, filters, isValorant],
  );
  const utilities = useMemo(() => (detail ? utilityOptions(detail, isValorant, filters.agent) : []), [detail, isValorant, filters.agent]);
  const agents = useMemo(() => presentAgents(isValorant ? (detail?.agents ?? []) : [], lineups ?? []), [detail, isValorant, lineups]);
  const zones = useMemo(
    () => groupLineupsByZone(agentScoped).flatMap((group) => (group.lineups[0]?.target_zone ? [{ value: group.zoneSlug, label: `${group.zoneName} (${group.lineups.length})` }] : [])),
    [agentScoped],
  );

  const title = detail?.name ?? mapSlug;
  const header = <Stack.Screen options={{ headerShown: true, title, headerBackTitle: MAP_BOARD_MESSAGES.backTitle }} />;

  if (detailQuery.isFetching && !detail) {
    return (
      <>
        {header}
        <MapBoardSkeleton />
      </>
    );
  }
  if (!detail) {
    return (
      <>
        {header}
        <EmptyState
          action={{ label: MAP_BOARD_MESSAGES.retry, loadingText: MAP_BOARD_MESSAGES.retrying, onPress: refresh }}
          body={GAMES_MESSAGES.checkConnection}
          heading={MAP_BOARD_MESSAGES.loadFailed}
        />
      </>
    );
  }

  const sideSegments: { value: SideFilter; label: string }[] = [
    { value: "side_a", label: sideLabel("side_a", game) },
    { value: "side_b", label: sideLabel("side_b", game) },
    { value: "any", label: sideLabel("any", game) },
  ];
  const zoneName = filters.zone ? (detail.zones.find((zone) => zone.slug === filters.zone)?.name ?? null) : null;

  function renderEmpty() {
    if (!lineups) {
      if (lineupsQuery.error) {
        return (
          <SectionError message={MAP_BOARD_MESSAGES.lineupsFailed} onRetry={() => lineupsQuery.refetch()} retryLabel={MAP_BOARD_MESSAGES.retry} retryingLabel={MAP_BOARD_MESSAGES.retrying} />
        );
      }
      return <LineupRowsSkeleton />;
    }
    return (
      <EmptyState
        action={hasActiveFilter(filters) ? { label: MAP_BOARD_MESSAGES.clearFilters, onPress: () => setFilters(NO_FILTERS) } : undefined}
        body=""
        heading={noLineupsMessage(detail?.name ?? "", filters, utilities, game, zoneName)}
      />
    );
  }

  return (
    <>
      {header}
      <SectionList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={renderEmpty()}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <StaleDataBanner isShown={Boolean(detailQuery.error || lineupsQuery.error) && Boolean(lineups)} />
            <MapBoardHeader
              agents={agents}
              detail={detail}
              filters={filters}
              onChange={setFilters}
              onRetryPicture={() => void detailQuery.refetch()}
              sideSegments={sideSegments}
              utilities={utilities}
              zones={zones}
            />
          </View>
        }
        contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
        keyExtractor={(lineup) => lineup.id}
        refreshControl={refreshControl}
        renderItem={({ item }) => <LineupRow game={game} lineup={item} onPress={() => void openWebsite(WEB_BASE_URL, `/lineups/${item.id}`)} />}
        renderSectionHeader={({ section }) => <ZoneHeading count={section.data.length} name={section.zoneName} />}
        sections={sections}
        stickySectionHeadersEnabled={false}
        style={{ backgroundColor: colors.background }}
        testID="map-board"
      />
    </>
  );
}
