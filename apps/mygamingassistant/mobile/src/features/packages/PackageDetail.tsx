import { useGetGamesQuery, useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupPackageQuery } from "@mygamingassistant/api-client/store/lineupPackagesApi";
import { useGetLineupsQuery } from "@mygamingassistant/api-client/store/lineupsApi";
import { packageSideLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { EmptyState, goBackOr, ListSeparator, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { skipToken } from "@reduxjs/toolkit/query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { FlatList, Text } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import { PACKAGES_TAB } from "../../constants/tabs";
import { useRefetchLineups } from "../../hooks/useRefetchLineups";
import { isNotFound } from "../../utils/apiErrors";
import { packageDetails } from "../../utils/packageDetails";
import PackageDetailSkeleton from "./PackageDetailSkeleton";
import PackageLineupRow from "./PackageLineupRow";
import PackagePinAll from "./PackagePinAll";

/**
 * A package and its lineups, in the order the package keeps them. A package has one game and map, so its lineups come
 * from that map's list (the same request the map screen makes); any the list lacks are loaded by id. A lineup opens its own screen.
 */
export default function PackageDetail({ id }: { id: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const { name: linkedName } = useLocalSearchParams<{ name?: string }>();
  const packageQuery = useGetLineupPackageQuery(id);
  const pkg = packageQuery.data;
  const gamesQuery = useGetGamesQuery();
  const game = gamesQuery.data?.find((each) => each.id === pkg?.game_id);
  const mapsQuery = useGetMapsQuery(game?.slug ?? skipToken);
  const map = mapsQuery.data?.find((each) => each.id === pkg?.map_id);
  // Same arguments as the map screen's unfiltered request, so its answer is shared. A package with no lineups needn't ask.
  const hasLineups = Boolean(pkg?.lineup_ids.length);
  const lineupsQuery = useGetLineupsQuery(game && map && hasLineups ? { game_slug: game.slug, map_slug: map.slug } : skipToken);
  const lineupsById = useMemo(() => new Map((lineupsQuery.data ?? []).map((lineup) => [lineup.id, lineup])), [lineupsQuery.data]);

  const refetchLineups = useRefetchLineups();
  const errors = [packageQuery.error, gamesQuery.error, mapsQuery.error, lineupsQuery.error];
  // Lineups the map's list lacks load one by one; refreshing asks again for those a row is showing.
  const strays = (pkg?.lineup_ids ?? []).filter((lineupId) => !lineupsById.has(lineupId));
  const { refresh, refreshControl, isRefreshing } = useRefresh(
    () =>
      Promise.all([
        packageQuery.refetch(),
        gamesQuery.refetch(),
        game ? mapsQuery.refetch() : undefined,
        game && map && hasLineups ? lineupsQuery.refetch() : undefined,
        refetchLineups(strays),
      ]),
    errors,
  );
  const title = pkg?.name ?? (typeof linkedName === "string" && linkedName ? linkedName : PACKAGES_MESSAGES.fallbackTitle);
  const header = <Stack.Screen options={{ headerShown: true, title, headerBackTitle: PACKAGES_TAB.title }} />;

  if (isNotFound(packageQuery.error)) {
    return (
      <>
        {header}
        <EmptyState
          action={{ label: PACKAGES_MESSAGES.backToPackages, onPress: () => goBackOr("/packages") }}
          body={PACKAGES_MESSAGES.notFoundBody}
          heading={PACKAGES_MESSAGES.notFoundHeading}
        />
      </>
    );
  }
  const isResolving = packageQuery.isLoading || gamesQuery.isLoading || mapsQuery.isLoading || lineupsQuery.isLoading;
  if (isResolving && !isRefreshing) {
    return (
      <>
        {header}
        <PackageDetailSkeleton />
      </>
    );
  }
  const failed = !pkg || (gamesQuery.error && !gamesQuery.data) || (mapsQuery.error && !mapsQuery.data) || (lineupsQuery.error && !lineupsQuery.data);
  if (failed) {
    return (
      <>
        {header}
        <EmptyState
          action={{ label: PACKAGES_MESSAGES.retry, loadingText: PACKAGES_MESSAGES.retrying, onPress: refresh }}
          body={PACKAGES_MESSAGES.checkConnection}
          heading={pkg ? PACKAGES_MESSAGES.lineupsLoadFailed : PACKAGES_MESSAGES.detailLoadFailed}
        />
      </>
    );
  }

  const details = packageDetails({ gameName: game?.name, mapName: map?.name, sideLabel: packageSideLabel(pkg.side, game), lineupCount: pkg.lineup_ids.length });
  return (
    <>
      {header}
      <FlatList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={<EmptyState body={PACKAGES_MESSAGES.noLineupsBody} heading={PACKAGES_MESSAGES.noLineupsHeading} />}
        ListHeaderComponent={
          <>
            <StaleDataBanner isShown={errors.some(Boolean)} style={{ marginBottom: spacing.md }} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{details}</Text>
            <PackagePinAll game={gamesQuery.data ? (game ?? null) : undefined} pkg={pkg} />
            {pkg.lineup_ids.length > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MAP_BOARD_MESSAGES.lineupHint}</Text> : null}
          </>
        }
        ListHeaderComponentStyle={{ gap: spacing.xs, marginBottom: spacing.md }}
        contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
        data={pkg.lineup_ids}
        keyExtractor={(lineupId) => lineupId}
        refreshControl={refreshControl}
        renderItem={({ item }) => <PackageLineupRow game={game} lineup={lineupsById.get(item)} lineupId={item} />}
        style={{ backgroundColor: colors.background }}
        testID="package-detail"
      />
    </>
  );
}
