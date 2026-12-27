import { gamesApi, useGetGamesQuery, useGetMapDetailQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupsQuery, useGetZoneDensityQuery } from "@mygamingassistant/api-client/store/lineupsApi";
import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";
import { WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import { isCompanionSlug } from "@mygamingassistant/api-client/utils/isCompanionSlug";
import { filterByAgent, filterByZone } from "@mygamingassistant/api-client/utils/lineupFilters";
import { groupByZone } from "@mygamingassistant/api-client/utils/groupByZone";
import { sideLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { EmptyState, goBackOr, ListSeparator, SectionError, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { skipToken } from "@reduxjs/toolkit/query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SectionList, Text, View } from "react-native";
import FiltersButton from "../../components/filters/FiltersButton";
import { GAMES_MESSAGES, MAP_BOARD_MESSAGES, MAPS_MESSAGES } from "../../constants/gameBoard";
import { FOCUSED_ROW_VIEW_POSITION, MAX_SCROLL_TRIES } from "../../constants/mapBoardLayout";
import { useMapBoardFilters } from "../../hooks/useMapBoardFilters";
import { useMapBoardView } from "../../hooks/useMapBoardView";
import type { ActiveFilterChip } from "../../types/ActiveFilterChip";
import type { LineupSection } from "../../types/LineupSection";
import type { MinimapPinsView } from "../../types/MinimapPinsView";
import type { SideSegment } from "../../types/SideSegment";
import { isNotFound } from "../../utils/apiErrors";
import { activeFilterChips, boardChipOptions, zoneNameOf } from "../../utils/chipOptions";
import { focusedLineupPosition } from "../../utils/focusedLineupPosition";
import { noLineupsMessage } from "../../utils/lineupLabels";
import { activeFilterCount, hasActiveFilter, NO_FILTERS, toggleAgent, toggleUtility, toggleZone, withSide } from "../../utils/mapFilters";
import { WOW_GAME_NAME } from "../../constants/wowMenu";
import CompanionGameNotice from "./CompanionGameNotice";
import FiltersSheet from "./FiltersSheet";
import LineupRow from "./LineupRow";
import LineupRowsSkeleton from "./LineupRowsSkeleton";
import MapBoardHeader from "./MapBoardHeader";
import MapBoardSkeleton from "./MapBoardSkeleton";
import ZoneHeading from "./ZoneHeading";

/**
 * A map and its lineups: the website's /:gameSlug/:mapSlug page. Side and utility narrow the list on the server, as on
 * the website; the agent and the zone narrow what's loaded. The filters live in the address, so Back returns to them.
 */
export default function MapDetailScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  const { gameSlug, mapSlug } = useLocalSearchParams<{ gameSlug: string; mapSlug: string }>();
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const { data: games } = useGetGamesQuery();
  const game = games?.find((each) => each.slug === gameSlug);
  const isCompanion = isCompanionSlug(gameSlug, game);

  // The maps list is usually cached from the screen before, so the title needn't wait for the map itself.
  const { data: maps } = gamesApi.endpoints.getMaps.useQueryState(gameSlug);
  const cachedName = maps?.find((each) => each.slug === mapSlug)?.name;

  const detailQuery = useGetMapDetailQuery(isCompanion ? skipToken : { gameSlug, mapSlug });
  const detail = detailQuery.data;
  // Only a game with agents (Valorant) has the agent filter.
  const isValorant = (detail?.agents.length ?? 0) > 0;
  const { filters, setFilters } = useMapBoardFilters(detail);
  const { pinMode, setPinMode, focusedLineupId } = useMapBoardView();
  const lineupsQuery = useGetLineupsQuery(
    isCompanion
      ? skipToken
      : {
          game_slug: gameSlug,
          map_slug: mapSlug,
          side: filters.side === "any" ? undefined : filters.side,
          utility_type_slugs: filters.utilities.length ? filters.utilities.join(",") : undefined,
        },
  );
  // The zones' lineup counts follow the side and utility the board is narrowed to, as on the website.
  const densityQuery = useGetZoneDensityQuery(
    isCompanion
      ? skipToken
      : {
          game_slug: gameSlug,
          map_slug: mapSlug,
          side: filters.side === "any" ? undefined : filters.side,
          util: filters.utilities.length ? filters.utilities.join(",") : undefined,
        },
  );
  // currentData is empty while a changed filter loads, so the list shows a skeleton; the chips use data, the last answer, so they stay put.
  const lineups = lineupsQuery.currentData;

  const { refresh, refreshControl, isRefreshing } = useRefresh(() => Promise.all([detailQuery.refetch(), lineupsQuery.refetch()]), [detailQuery.error, lineupsQuery.error]);

  const options = useMemo(() => (detail ? boardChipOptions(detail, lineupsQuery.data, filters, isValorant) : null), [detail, lineupsQuery.data, filters, isValorant]);
  const sections = useMemo<LineupSection[]>(
    () => groupByZone(filterByZone(filterByAgent(lineups ?? [], filters.agent, isValorant), filters.zone)).map((group) => ({ ...group, data: group.lineups })),
    [lineups, filters.agent, filters.zone, isValorant],
  );

  const listRef = useRef<SectionList<Lineup, LineupSection>>(null);
  const focusedPosition = useMemo(() => focusedLineupPosition(sections, focusedLineupId), [sections, focusedLineupId]);
  // A row that hasn't been drawn can't be scrolled to: the list says so, and goes where it estimates the row to be; each try after that is one render later.
  const [scrollTries, setScrollTries] = useState(0);
  useEffect(() => {
    if (!focusedPosition || scrollTries > MAX_SCROLL_TRIES) return;
    listRef.current?.scrollToLocation({ ...focusedPosition, viewPosition: FOCUSED_ROW_VIEW_POSITION, animated: false });
  }, [focusedPosition, scrollTries]);
  const onScrollToIndexFailed = useCallback((info: { index: number; averageItemLength: number }) => {
    listRef.current?.getScrollResponder()?.scrollTo({ y: info.index * info.averageItemLength, animated: false });
    setScrollTries((tries) => tries + 1);
  }, []);

  const companionName = game?.name ?? (gameSlug === WOW_FOREVER_SLUG ? WOW_GAME_NAME : MAPS_MESSAGES.fallbackTitle);
  const title = isCompanion ? companionName : (detail?.name ?? cachedName ?? MAP_BOARD_MESSAGES.fallbackTitle);
  const filterCount = activeFilterCount(filters);
  let densityStatus: MinimapPinsView["densityStatus"] = "loading";
  if (densityQuery.currentData) densityStatus = "ready";
  else if (densityQuery.isError) densityStatus = "failed";
  const header = (
    <Stack.Screen
      options={{ headerShown: true, title, headerRight: detail ? () => <FiltersButton count={filterCount} isHeaderButton onPress={() => setIsSheetOpen(true)} /> : undefined }}
    />
  );

  if (isCompanion) {
    return (
      <>
        {header}
        <CompanionGameNotice game={game} slug={gameSlug} />
      </>
    );
  }
  if (isNotFound(detailQuery.error)) {
    return (
      <>
        {header}
        <EmptyState
          action={{ label: MAP_BOARD_MESSAGES.backToMaps, onPress: () => goBackOr({ pathname: "/[gameSlug]", params: { gameSlug } }) }}
          body={MAP_BOARD_MESSAGES.notFoundBody}
          heading={MAP_BOARD_MESSAGES.notFoundHeading}
        />
      </>
    );
  }
  if (detailQuery.isFetching && !detail && !isRefreshing) {
    return (
      <>
        {header}
        <MapBoardSkeleton />
      </>
    );
  }
  if (!detail || !options) {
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

  const sideSegments: SideSegment[] = (["side_a", "side_b", "any"] as const).map((value) => ({ value, label: sideLabel(value, game) }));
  const zoneName = filters.zone ? zoneNameOf(detail, filters.zone) : null;
  const minimapPins: MinimapPinsView = {
    zones: detail.zones,
    density: densityQuery.currentData,
    densityStatus,
    lineups: lineups ?? [],
    pinMode,
    activeZoneSlug: filters.zone,
    focusedLineupId,
  };
  const openLineup = (id: string) => router.push({ pathname: "/lineups/[id]", params: { id } });

  function removeChip(chip: ActiveFilterChip): void {
    if (chip.kind === "agent") setFilters(toggleAgent(filters, chip.value));
    else if (chip.kind === "utility") setFilters(toggleUtility(filters, chip.value));
    else setFilters(toggleZone(filters, chip.value));
  }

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
        body={noLineupsMessage(detail?.name ?? "", filters, options?.utilities ?? [], game, zoneName)}
        heading={MAP_BOARD_MESSAGES.noLineupsHeading}
      />
    );
  }

  return (
    <>
      {header}
      <FiltersSheet
        activeCount={filterCount}
        filters={filters}
        isOpen={isSheetOpen}
        isValorant={isValorant}
        onChange={setFilters}
        onClose={() => setIsSheetOpen(false)}
        options={options}
      />
      <SectionList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={renderEmpty()}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <StaleDataBanner isShown={Boolean(detailQuery.error || lineupsQuery.error) && Boolean(lineups)} />
            <MapBoardHeader
              activeChips={activeFilterChips(filters, options, zoneName)}
              detail={detail}
              onRemoveChip={removeChip}
              minimap={{
                pins: minimapPins,
                onPinModeChange: setPinMode,
                onToggleZone: (zone) => setFilters(toggleZone(filters, zone.slug)),
                onRetryCounts: () => densityQuery.refetch(),
                onOpenLineup: openLineup,
              }}
              onRetryPicture={() => void detailQuery.refetch()}
              onSideChange={(side: SideFilter) => setFilters(withSide(filters, side))}
              side={filters.side}
              sideSegments={sideSegments}
            />
            {sections.length > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MAP_BOARD_MESSAGES.lineupHint}</Text> : null}
          </View>
        }
        contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
        keyExtractor={(lineup) => lineup.id}
        refreshControl={refreshControl}
        onScrollToIndexFailed={onScrollToIndexFailed}
        ref={listRef}
        renderItem={({ item }) => <LineupRow game={game} isFocused={item.id === focusedLineupId} lineup={item} onPress={() => openLineup(item.id)} />}
        renderSectionHeader={({ section }) => <ZoneHeading count={section.data.length} name={section.zoneName} />}
        sections={sections}
        stickySectionHeadersEnabled
        style={{ backgroundColor: colors.background }}
        testID="map-board"
      />
    </>
  );
}
