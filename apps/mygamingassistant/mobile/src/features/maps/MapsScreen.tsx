import { useGetGamesQuery, useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import type { GameMap } from "@mygamingassistant/api-client/types/game";
import { isCompanionSlug } from "@mygamingassistant/api-client/utils/isCompanionSlug";
import { EmptyState, goBackOr, ListSeparator, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { skipToken } from "@reduxjs/toolkit/query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { FlatList, View } from "react-native";
import { GAMES_MESSAGES, MAPS_MESSAGES } from "../../constants/gameBoard";
import { useMapColumns } from "../../hooks/useMapColumns";
import { isNotFound } from "../../utils/apiErrors";
import CompanionGameNotice from "./CompanionGameNotice";
import MapCard from "./MapCard";
import MapsSkeleton from "./MapsSkeleton";

/** A lineup game's maps, two to a row (one at a large text size): the website's /:gameSlug page. A companion game's slug has no maps, and says what isn't in the app. */
export default function MapsScreen() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const { gameSlug } = useLocalSearchParams<{ gameSlug: string }>();
  const { data: games } = useGetGamesQuery();
  const game = games?.find((each) => each.slug === gameSlug);
  const hasNoMaps = isCompanionSlug(gameSlug, game);
  const { data: maps, error, isFetching, refetch } = useGetMapsQuery(hasNoMaps ? skipToken : gameSlug);
  const { refresh, refreshControl, isRefreshing } = useRefresh(refetch, error);
  const columns = useMapColumns();
  const title = game?.name ?? MAPS_MESSAGES.fallbackTitle;
  // An odd map out takes half a row, not the whole of it.
  const items: (GameMap | null)[] = maps && maps.length % columns ? [...maps, null] : (maps ?? []);

  function renderEmpty() {
    if (isFetching && !isRefreshing) return <MapsSkeleton />;
    if (isNotFound(error)) {
      return (
        <EmptyState
          action={{ label: MAPS_MESSAGES.backToGames, onPress: () => goBackOr("/") }}
          body={MAPS_MESSAGES.notFoundBody}
          heading={MAPS_MESSAGES.notFoundHeading}
        />
      );
    }
    if (error) {
      return (
        <EmptyState
          action={{ label: GAMES_MESSAGES.retry, loadingText: GAMES_MESSAGES.retrying, onPress: refresh }}
          body={GAMES_MESSAGES.checkConnection}
          heading={MAPS_MESSAGES.loadFailed}
        />
      );
    }
    return <EmptyState body={MAPS_MESSAGES.emptyBody} heading={MAPS_MESSAGES.emptyHeading} />;
  }

  if (hasNoMaps) {
    return (
      <>
        <Stack.Screen options={{ headerShown: true, title }} />
        <CompanionGameNotice game={game} slug={gameSlug} />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title }} />
      <FlatList
        key={columns}
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={renderEmpty()}
        ListHeaderComponent={<StaleDataBanner isShown={Boolean(error) && Boolean(maps)} style={{ marginBottom: spacing.md }} />}
        columnWrapperStyle={items.length && columns > 1 ? { gap: spacing.md } : undefined}
        contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
        data={items}
        keyExtractor={(map, index) => map?.id ?? `spacer-${index}`}
        numColumns={columns}
        refreshControl={refreshControl}
        renderItem={({ item }) =>
          item ? <MapCard map={item} onPress={() => router.push({ pathname: "/[gameSlug]/[mapSlug]", params: { gameSlug, mapSlug: item.slug } })} /> : <View style={{ flex: 1 }} />
        }
        style={{ backgroundColor: colors.background }}
        testID="maps-grid"
      />
    </>
  );
}
