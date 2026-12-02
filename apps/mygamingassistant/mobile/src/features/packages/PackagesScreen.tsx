import { useGetGamesQuery, useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupPackagesQuery } from "@mygamingassistant/api-client/store/lineupPackagesApi";
import { EmptyState, ListSeparator, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { skipToken } from "@reduxjs/toolkit/query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList } from "react-native";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import type { PackageFilters } from "../../types/PackageFilters";
import { hasPackageFilter, isLineupGame, NO_PACKAGE_FILTERS } from "../../utils/packageFilters";
import PackageCard from "./PackageCard";
import PackageFilterBar from "./PackageFilterBar";
import PackagesSkeleton from "./PackagesSkeleton";

/** The Packages tab: the website's /packages page. Named bundles of lineups, narrowed by game, map and side; one opens its lineups. */
export default function PackagesScreen() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const [filters, setFilters] = useState<PackageFilters>(NO_PACKAGE_FILTERS);

  const { data: allGames } = useGetGamesQuery();
  const games = useMemo(() => allGames?.filter(isLineupGame) ?? [], [allGames]);
  const selectedGame = games.find((game) => game.id === filters.gameId);
  const { data: maps } = useGetMapsQuery(selectedGame?.slug ?? skipToken);

  const { currentData: packages, error, isFetching, refetch } = useGetLineupPackagesQuery({
    game_id: filters.gameId,
    map_id: filters.mapId,
    side: filters.side,
  });
  // currentData is empty while a changed filter loads, so the list shows a skeleton rather than the last filter's packages.
  const { refresh, refreshControl, isRefreshing } = useRefresh(refetch, error);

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
    <FlatList
      ItemSeparatorComponent={ListSeparator}
      ListEmptyComponent={renderEmpty()}
      ListHeaderComponent={
        <>
          <StaleDataBanner isShown={Boolean(error) && Boolean(packages)} style={{ marginBottom: spacing.md }} />
          <PackageFilterBar filters={filters} games={games} maps={maps ?? []} onChange={setFilters} selectedGame={selectedGame} />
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
          onPress={() => router.push({ pathname: "/packages/[id]", params: { id: item.id } })}
          pkg={item}
        />
      )}
      style={{ backgroundColor: colors.background }}
      testID="packages-list"
    />
  );
}
