import { useGetGamesQuery } from "@mygamingassistant/api-client/store/gamesApi";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { EmptyState, ListSeparator, StaleDataBanner, useOpenWebsite, useRefresh, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { FlatList } from "react-native";
import { WEB_BASE_URL } from "../../constants/api";
import { GAMES_MESSAGES } from "../../constants/gameBoard";
import { companionLandingPath } from "../../utils/gameLinks";
import GameCard from "./GameCard";
import GamesSkeleton from "./GamesSkeleton";

/** The Games tab: the website's home page. A lineup game opens its maps here; a companion game opens its website section. */
export default function GamesScreen() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const openWebsite = useOpenWebsite();
  const { data: games, error, isFetching, refetch } = useGetGamesQuery();
  const { refresh, refreshControl } = useRefresh(refetch, error);

  function open(game: Game): void {
    const landingPath = companionLandingPath(game);
    if (landingPath) void openWebsite(WEB_BASE_URL, landingPath);
    else router.push({ pathname: "/[gameSlug]", params: { gameSlug: game.slug } });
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
      data={games ?? []}
      keyExtractor={(game) => game.id}
      refreshControl={refreshControl}
      renderItem={({ item }) => <GameCard game={item} onPress={() => open(item)} opensWebsite={companionLandingPath(item) !== null} />}
      style={{ backgroundColor: colors.background }}
      testID="games-list"
    />
  );
}
