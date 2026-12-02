import { useGetGamesQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupPackageQuery } from "@mygamingassistant/api-client/store/lineupPackagesApi";
import { EmptyState, goBackOr, ListSeparator, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { Stack } from "expo-router";
import { FlatList, Text } from "react-native";
import { GAMES_MESSAGES } from "../../constants/gameBoard";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import { isNotFound } from "../../utils/apiErrors";
import { lineupCountLabel, packageSideLabel } from "../../utils/packageFilters";
import PackageDetailSkeleton from "./PackageDetailSkeleton";
import PackageLineupRow from "./PackageLineupRow";

/** A package and its lineups, in the order the package keeps them. A lineup opens its own screen. */
export default function PackageDetail({ id }: { id: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const { data: games } = useGetGamesQuery();
  const { data: pkg, error, isFetching, refetch } = useGetLineupPackageQuery(id);
  const { refresh, refreshControl, isRefreshing } = useRefresh(refetch, error);
  const game = games?.find((each) => each.id === pkg?.game_id);
  const header = <Stack.Screen options={{ headerShown: true, title: pkg?.name ?? PACKAGES_MESSAGES.fallbackTitle }} />;

  if (isNotFound(error)) {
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
  if (isFetching && !pkg && !isRefreshing) {
    return (
      <>
        {header}
        <PackageDetailSkeleton />
      </>
    );
  }
  if (!pkg) {
    return (
      <>
        {header}
        <EmptyState
          action={{ label: PACKAGES_MESSAGES.retry, loadingText: PACKAGES_MESSAGES.retrying, onPress: refresh }}
          body={GAMES_MESSAGES.checkConnection}
          heading={PACKAGES_MESSAGES.detailLoadFailed}
        />
      </>
    );
  }

  const details = [game?.name, packageSideLabel(pkg.side, game), lineupCountLabel(pkg.lineup_ids.length)].filter(Boolean).join(" · ");
  return (
    <>
      {header}
      <FlatList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={<EmptyState body={PACKAGES_MESSAGES.noLineupsBody} heading={PACKAGES_MESSAGES.noLineupsHeading} />}
        ListHeaderComponent={
          <>
            <StaleDataBanner isShown={Boolean(error)} style={{ marginBottom: spacing.md }} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{details}</Text>
            {pkg.lineup_ids.length > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PACKAGES_MESSAGES.lineupHint}</Text> : null}
          </>
        }
        ListHeaderComponentStyle={{ gap: spacing.xs, marginBottom: spacing.md }}
        contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
        data={pkg.lineup_ids}
        keyExtractor={(lineupId) => lineupId}
        refreshControl={refreshControl}
        renderItem={({ item }) => <PackageLineupRow game={game} lineupId={item} />}
        style={{ backgroundColor: colors.background }}
        testID="package-detail"
      />
    </>
  );
}
