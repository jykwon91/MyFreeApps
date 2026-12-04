import { useGetGamesQuery } from "@mygamingassistant/api-client/store/gamesApi";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { getGameLandingPath } from "@mygamingassistant/api-client/utils/getGameLandingPath";
import { EmptyState, ListSeparator, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { type Href, useRouter } from "expo-router";
import { FlatList } from "react-native";
import { GAMES_MESSAGES } from "../../constants/gameBoard";
import { phoneGames } from "../../utils/phoneGames";
import GameCard from "./GameCard";
import GamesSkeleton from "./GamesSkeleton";

/** The Games tab: every game the app has screens for; a game opens its maps, or WoW Forever its menu. */
export default function GamesScreen() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const { data: games, error, isFetching, refetch } = useGetGamesQuery();
  const { refresh, refreshControl } = useRefresh(refetch, error);

  function open(game: Game): void {
    router.push(getGameLandingPath(game) as Href);
  }

  function renderEmpty() {
    if (isFetching) return <GamesSkeleton />;
    if (error) {
      return (
        <EmptyState
          action={{ label: GAMES_MESSAGES.retry, loadingText: GAMES_MESSAGES.retrying, onPress: refresh }}
          body={GAMES_MESSAGES.checkConnection}
          heading={GAMES_MESSAGES.loadFailed}
        />
      );
    }
    return <EmptyState body={GAMES_MESSAGES.emptyBody} heading={GAMES_MESSAGES.emptyHeading} />;
  }

  return (
    <FlatList
      ItemSeparatorComponent={ListSeparator}
      ListEmptyComponent={renderEmpty()}
      ListHeaderComponent={<StaleDataBanner isShown={Boolean(error) && Boolean(games)} style={{ marginBottom: spacing.md }} />}
      contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
      data={games ? phoneGames(games) : []}
      keyExtractor={(game) => game.id}
      refreshControl={refreshControl}
      renderItem={({ item }) => <GameCard game={item} onPress={() => open(item)} />}
      style={{ backgroundColor: colors.background }}
      testID="games-list"
    />
  );
}
