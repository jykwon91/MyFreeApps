import { useGetGamesQuery, useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupPackagesQuery } from "@mygamingassistant/api-client/store/lineupPackagesApi";
import { isLineupGame } from "@mygamingassistant/api-client/utils/isLineupGame";
import { EmptyState, ListSeparator, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { skipToken } from "@reduxjs/toolkit/query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList } from "react-native";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import { usePackageFilters } from "../../hooks/usePackageFilters";
import { loadHint } from "../../utils/loadHint";
import { hasPackageFilter, knownPackageFilters, NO_PACKAGE_FILTERS, packageFilterChips, sheetFilterCount } from "../../utils/packageFilters";
import PackageCard from "./PackageCard";
import PackageFilterBar from "./PackageFilterBar";
import PackageFiltersSheet from "./PackageFiltersSheet";
import PackagesSkeleton from "./PackagesSkeleton";

/** The Packages tab: the website's /packages page. Named bundles of lineups, narrowed by game, map and side; one opens its lineups. */
export default function PackagesScreen() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const { filters: addressFilters, setFilters } = usePackageFilters();

  const gamesQuery = useGetGamesQuery();
  const games = useMemo(() => (gamesQuery.data ?? []).filter(isLineupGame), [gamesQuery.data]);
  const selectedGame = games.find((game) => game.id === addressFilters.gameId);
  const mapsQuery = useGetMapsQuery(selectedGame?.slug ?? skipToken);
  const maps = mapsQuery.currentData;
  // A game or map the address names that doesn't exist is dropped once they've loaded.
  const filters = knownPackageFilters(addressFilters, gamesQuery.data && games, maps);

  const { currentData: packages, error, isFetching, refetch } = useGetLineupPackagesQuery({
    game_id: filters.gameId,
    map_id: filters.mapId,
    side: filters.side,
  });
  // currentData is empty while a changed filter loads, so the list shows a skeleton rather than the last filter's packages.
  const { refresh, refreshControl, isRefreshing } = useRefresh(
    () => Promise.all([refetch(), gamesQuery.refetch(), selectedGame ? mapsQuery.refetch() : undefined]),
    [error, gamesQuery.error, mapsQuery.error],
  );

  const gamesHint = loadHint(gamesQuery.isLoading, Boolean(gamesQuery.error) && !gamesQuery.data, PACKAGES_MESSAGES.loadingGames, PACKAGES_MESSAGES.gamesFailed);
  const mapsHint = loadHint(mapsQuery.isFetching && !maps, Boolean(mapsQuery.error) && !maps, PACKAGES_MESSAGES.loadingMaps, PACKAGES_MESSAGES.mapsFailed);

  function renderEmpty() {
    if (isFetching && !isRefreshing) return <PackagesSkeleton />;
    if (error) {
      return (
        <EmptyState
          action={{ label: PACKAGES_MESSAGES.retry, loadingText: PACKAGES_MESSAGES.retrying, onPress: refresh }}
          body={PACKAGES_MESSAGES.checkConnection}
          heading={PACKAGES_MESSAGES.loadFailed}
        />
      );
    }
    if (hasPackageFilter(filters)) {
      return (
        <EmptyState
          action={{ label: PACKAGES_MESSAGES.clearFilters, onPress: () => setFilters(NO_PACKAGE_FILTERS) }}
          body={PACKAGES_MESSAGES.emptyFilteredBody}
          heading={PACKAGES_MESSAGES.emptyFilteredHeading}
        />
      );
    }
    return <EmptyState body={PACKAGES_MESSAGES.emptyBody} heading={PACKAGES_MESSAGES.emptyHeading} />;
  }

  return (
    <>
      <PackageFiltersSheet
        activeCount={sheetFilterCount(filters)}
        filters={filters}
        game={selectedGame}
        isOpen={isSheetOpen}
        maps={maps ?? []}
        mapsHint={mapsHint}
        onChange={setFilters}
        onClose={() => setIsSheetOpen(false)}
      />
      <FlatList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={renderEmpty()}
        ListHeaderComponent={
          <>
            <StaleDataBanner isShown={Boolean(error) && Boolean(packages)} style={{ marginBottom: spacing.md }} />
            <PackageFilterBar
              chips={packageFilterChips(filters, selectedGame, maps)}
              filters={filters}
              games={games}
              gamesHint={gamesHint}
              onChange={setFilters}
              onOpenSheet={() => setIsSheetOpen(true)}
              sheetCount={sheetFilterCount(filters)}
            />
          </>
        }
        ListHeaderComponentStyle={{ marginBottom: spacing.lg }}
        contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
        data={packages ?? []}
        keyExtractor={(pkg) => pkg.id}
        refreshControl={refreshControl}
        renderItem={({ item }) => (
          <PackageCard
            game={games.find((game) => game.id === item.game_id)}
            onPress={() => router.push({ pathname: "/packages/[id]", params: { id: item.id, name: item.name } })}
            pkg={item}
            showGame={!filters.gameId}
          />
        )}
        style={{ backgroundColor: colors.background }}
        testID="packages-list"
      />
    </>
  );
}
