import { gamesApi, useGetGamesQuery, useGetMapDetailQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupsQuery, useGetZoneDensityQuery } from "@mygamingassistant/api-client/store/lineupsApi";
import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";
import { WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import { isCompanionSlug } from "@mygamingassistant/api-client/utils/isCompanionSlug";
import { filterByAgent, filterByZone } from "@mygamingassistant/api-client/utils/lineupFilters";
import { groupByZone } from "@mygamingassistant/api-client/utils/groupByZone";
import { sideLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { Banner, EmptyState, goBackOr, ListSeparator, SectionError, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { skipToken } from "@reduxjs/toolkit/query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { SectionList, Text, View } from "react-native";
import FiltersButton from "../../components/filters/FiltersButton";
import { NO_DENSITY, NO_LINEUPS } from "../../constants/noLineups";
import { LOADOUT_MESSAGES, PIN_MESSAGES, ROUND_MODE_MESSAGES } from "../../constants/boardPins";
import { GAMES_MESSAGES, MAP_BOARD_MESSAGES, MAPS_MESSAGES } from "../../constants/gameBoard";
import { useLoadout } from "../../hooks/useLoadout";
import { useMapBoardFilters } from "../../hooks/useMapBoardFilters";
import { useMapBoardView } from "../../hooks/useMapBoardView";
import { usePins } from "../../hooks/usePins";
import { useExitRoundModeOnBack } from "../../hooks/useExitRoundModeOnBack";
import { useScrollToFocusedLineup } from "../../hooks/useScrollToFocusedLineup";
import { useBoardPrefsUnwritable } from "../../lib/boardPrefs";
import type { ActiveFilterChip } from "../../types/ActiveFilterChip";
import type { LineupSection } from "../../types/LineupSection";
import type { MinimapPinsView } from "../../types/MinimapPinsView";
import type { SideSegment } from "../../types/SideSegment";
import { isNotFound } from "../../utils/apiErrors";
import { activeFilterChips, boardChipOptions, zoneNameOf } from "../../utils/chipOptions";
import { noLineupsMessage } from "../../utils/lineupLabels";
import { pinnedLineupsInOrder } from "@mygamingassistant/api-client/utils/pinnedLineupsInOrder";
import { effectiveUtilities, isLoadoutExcludingAll } from "../../utils/loadout";
import { activeFilterCount, hasActiveFilter, NO_FILTERS, toggleAgent, toggleUtility, toggleZone, withSide } from "../../utils/mapFilters";
import { WOW_GAME_NAME } from "../../constants/wowMenu";
import CompanionGameNotice from "./CompanionGameNotice";
import FiltersSheet from "./FiltersSheet";
import LineupRow from "./LineupRow";
import LineupRowsSkeleton from "./LineupRowsSkeleton";
import MapBoardHeader from "./MapBoardHeader";
import MapBoardSkeleton from "./MapBoardSkeleton";
import RoundModeBoard from "./RoundModeBoard";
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
  const { pinMode, setPinMode, focusedLineupId, clearFocusedLineup, isRoundMode, setRoundMode } = useMapBoardView();
  // What's carried this round and what's pinned are kept per side, on the phone, as on the website.
  const loadout = useLoadout(gameSlug, filters.side);
  const pins = usePins(gameSlug, mapSlug, filters.side);
  const isUnwritable = useBoardPrefsUnwritable();
  const [isUnwritableDismissed, setIsUnwritableDismissed] = useState(false);
  // The loadout and the utility chips narrow together, to what both allow; when they allow nothing the board is empty, not unfiltered.
  const utilities = effectiveUtilities(loadout.loadout, filters.utilities);
  const isLoadoutEmpty = isLoadoutExcludingAll(loadout.loadout, filters.utilities);
  const utilitiesParam = utilities.length ? utilities.join(",") : undefined;
  useExitRoundModeOnBack(isRoundMode, () => setRoundMode(false));
  const lineupsQuery = useGetLineupsQuery(
    isCompanion || isLoadoutEmpty
      ? skipToken
      : {
          game_slug: gameSlug,
          map_slug: mapSlug,
          side: filters.side === "any" ? undefined : filters.side,
          utility_type_slugs: utilitiesParam,
        },
  );
  // The zones' lineup counts follow the side and utility the board is narrowed to, as on the website.
  const densityQuery = useGetZoneDensityQuery(
    isCompanion || isLoadoutEmpty
      ? skipToken
      : {
          game_slug: gameSlug,
          map_slug: mapSlug,
          side: filters.side === "any" ? undefined : filters.side,
          util: utilitiesParam,
        },
  );
  // currentData is empty while a changed filter loads, so the list shows a skeleton; the chips use data, the last answer, so they stay put.
  const lineups = isLoadoutEmpty ? NO_LINEUPS : lineupsQuery.currentData;

  const { refresh, refreshControl, isRefreshing } = useRefresh(() => Promise.all([detailQuery.refetch(), lineupsQuery.refetch()]), [detailQuery.error, lineupsQuery.error]);

  const options = useMemo(() => (detail ? boardChipOptions(detail, lineupsQuery.data, filters, isValorant, loadout.loadout) : null), [detail, lineupsQuery.data, filters, isValorant, loadout.loadout]);
  const sections = useMemo<LineupSection[]>(
    () => groupByZone(filterByZone(filterByAgent(lineups ?? [], filters.agent, isValorant), filters.zone)).map((group) => ({ ...group, data: group.lineups })),
    [lineups, filters.agent, filters.zone, isValorant],
  );

  const { listRef, onContentSizeChange, onScrollToIndexFailed, isFocusedLineupMissing } = useScrollToFocusedLineup(sections, focusedLineupId, lineups !== undefined);

  const companionName = game?.name ?? (gameSlug === WOW_FOREVER_SLUG ? WOW_GAME_NAME : MAPS_MESSAGES.fallbackTitle);
  const title = isCompanion ? companionName : (detail?.name ?? cachedName ?? MAP_BOARD_MESSAGES.fallbackTitle);
  const filterCount = activeFilterCount(filters) + loadout.loadout.length;
  let densityStatus: MinimapPinsView["densityStatus"] = "loading";
  // A board the loadout and chips leave empty asks for no counts: every area has none.
  if (densityQuery.currentData || isLoadoutEmpty) densityStatus = "ready";
  else if (densityQuery.isError) densityStatus = "failed";
  const header = (
    <Stack.Screen
      options={{ headerShown: true, title, headerRight: detail && !isRoundMode ? () => <FiltersButton count={filterCount} isHeaderButton onPress={() => setIsSheetOpen(true)} /> : undefined }}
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
    density: isLoadoutEmpty ? NO_DENSITY : densityQuery.currentData,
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
    else if (chip.kind === "loadout") loadout.toggle(chip.value);
    else setFilters(toggleZone(filters, chip.value));
  }

  /** Everything off, as on the website: the loadout of the side shown and of the side the view moves to ("any"). */
  function clearFilters(): void {
    setFilters(NO_FILTERS);
    loadout.clear("any");
  }

  /** One tap to the way out: just the loadout when it is all that narrows the board, else everything off. */
  function emptyBoardAction() {
    if (hasActiveFilter(filters)) return { label: MAP_BOARD_MESSAGES.clearFilters, onPress: clearFilters };
    if (loadout.loadout.length > 0) return { label: LOADOUT_MESSAGES.clearLoadout, onPress: () => loadout.clear() };
    return undefined;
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
    if (isLoadoutEmpty) {
      return <EmptyState action={{ label: LOADOUT_MESSAGES.clearLoadout, onPress: () => loadout.clear() }} body={LOADOUT_MESSAGES.noneMatchBody} heading={LOADOUT_MESSAGES.noneMatchHeading} />;
    }
    return (
      <EmptyState
        action={emptyBoardAction()}
        body={noLineupsMessage(detail?.name ?? "", { ...filters, utilities }, [...(options?.utilities ?? []), ...(options?.loadout ?? [])], game, zoneName)}
        heading={MAP_BOARD_MESSAGES.noLineupsHeading}
      />
    );
  }

  if (isRoundMode) {
    return (
      <>
        {header}
        <RoundModeBoard
          game={game}
          hasFailed={Boolean(lineupsQuery.error)}
          lineups={lineups && pinnedLineupsInOrder(lineups, pins.pinnedIds)}
          onClearFilters={clearFilters}
          onExit={() => setRoundMode(false)}
          onOpenLineup={openLineup}
          onRetry={() => void lineupsQuery.refetch()}
          onUnpin={pins.unpin}
          pinnedCount={pins.pinnedIds.length}
          status={ROUND_MODE_MESSAGES.statusLabel(game?.name ?? gameSlug, detail.name, sideLabel(filters.side, game))}
        />
      </>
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
        loadout={loadout}
        onChange={setFilters}
        onClose={() => setIsSheetOpen(false)}
        options={options}
      />
      <SectionList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={renderEmpty()}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            {isFocusedLineupMissing ? (
              <Banner actions={[{ label: MAP_BOARD_MESSAGES.dismiss, onPress: clearFocusedLineup }]} message={MAP_BOARD_MESSAGES.focusedLineupMissing} tone="info" />
            ) : null}
            <StaleDataBanner isShown={Boolean(detailQuery.error || lineupsQuery.error) && Boolean(lineups)} />
            {isUnwritable && !isUnwritableDismissed ? <Banner actions={[{ label: PIN_MESSAGES.dismiss, onPress: () => setIsUnwritableDismissed(true) }]} message={PIN_MESSAGES.unwritable} tone="warning" /> : null}
            <MapBoardHeader
              activeChips={activeFilterChips(filters, options, zoneName, loadout.loadout)}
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
              round={{ pinnedCount: lineups?.filter((lineup) => pins.isPinned(lineup.id)).length ?? 0, onEnter: () => setRoundMode(true) }}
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
        onContentSizeChange={onContentSizeChange}
        onScrollToIndexFailed={onScrollToIndexFailed}
        ref={listRef}
        renderItem={({ item }) => (
          <LineupRow
            game={game}
            isFocused={item.id === focusedLineupId}
            lineup={item}
            onPress={() => openLineup(item.id)}
            pin={{ isPinned: pins.isPinned(item.id), onToggle: () => (pins.isPinned(item.id) ? pins.unpin(item.id) : pins.pin(item.id)) }}
          />
        )}
        renderSectionHeader={({ section }) => <ZoneHeading count={section.data.length} name={section.zoneName} />}
        sections={sections}
        stickySectionHeadersEnabled
        style={{ backgroundColor: colors.background }}
        testID="map-board"
      />
    </>
  );
}
