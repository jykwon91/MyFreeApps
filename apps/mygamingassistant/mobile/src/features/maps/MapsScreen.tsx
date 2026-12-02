import { useGetGamesQuery, useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import type { GameMap } from "@mygamingassistant/api-client/types/game";
import { EmptyState, ListSeparator, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { FlatList, View } from "react-native";
import { GAMES_MESSAGES, MAPS_MESSAGES } from "../../constants/gameBoard";
import MapCard from "./MapCard";
import MapsSkeleton from "./MapsSkeleton";

const COLUMNS = 2;

/** A lineup game's maps, two to a row: the website's /:gameSlug page. */
export default function MapsScreen() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const { gameSlug } = useLocalSearchParams<{ gameSlug: string }>();
  const { data: games } = useGetGamesQuery();
  const { data: maps, error, isFetching, refetch } = useGetMapsQuery(gameSlug);
  const { refresh, refreshControl } = useRefresh(refetch, error);
  const title = games?.find((game) => game.slug === gameSlug)?.name ?? gameSlug;
  // An odd map out takes half a row, not the whole of it.
  const items: (GameMap | null)[] = maps && maps.length % COLUMNS ? [...maps, null] : (maps ?? []);

  function renderEmpty() {
    if (isFetching) return <MapsSkeleton />;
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

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title, headerBackTitle: MAPS_MESSAGES.backTitle }} />
      <FlatList
        ItemSeparatorComponent={ListSeparator}
        ListEmptyComponent={renderEmpty()}
        ListHeaderComponent={<StaleDataBanner isShown={Boolean(error) && Boolean(maps)} style={{ marginBottom: spacing.md }} />}
        columnWrapperStyle={items.length ? { gap: spacing.md } : undefined}
        contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
        data={items}
        keyExtractor={(map, index) => map?.id ?? `spacer-${index}`}
        numColumns={COLUMNS}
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
