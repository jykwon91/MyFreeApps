import { useGetGamesQuery } from "@mygamingassistant/api-client/store/gamesApi";
import type { Game } from "@mygamingassistant/api-client/types/game";
import { getGameLandingPath } from "@mygamingassistant/api-client/utils/getGameLandingPath";
import { ListSeparator, SectionError, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { type Href, useRouter } from "expo-router";
import { FlatList, Text, View } from "react-native";
import { GAMES_MESSAGES } from "../../constants/gameBoard";
import { lineupGames } from "../../utils/lineupGames";
import { phoneGameTagline } from "../../utils/phoneGameTagline";
import GameCard from "./GameCard";
import GamesSkeleton from "./GamesSkeleton";
import WowForeverCard from "./WowForeverCard";

/** The Games tab: the server's games with maps, then WoW Forever, which is there with or without the server. */
export default function GamesScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  const { data: games, error, refetch } = useGetGamesQuery();
  const { refreshControl } = useRefresh(refetch, error);
  const listed = games ? lineupGames(games) : [];

  function open(game: Game): void {
    router.push(getGameLandingPath(game) as Href);
  }

  /** Stands above WoW Forever until the server has answered. */
  function renderEmpty() {
    if (games) return undefined;
    if (error) {
      return (
        <SectionError message={GAMES_MESSAGES.loadFailed} onRetry={() => refetch()} retryLabel={GAMES_MESSAGES.retry} retryingLabel={GAMES_MESSAGES.retrying} />
      );
    }
    return <GamesSkeleton />;
  }

  return (
    <FlatList
      ItemSeparatorComponent={ListSeparator}
      ListEmptyComponent={renderEmpty()}
      ListFooterComponent={
        <View style={{ marginTop: games && listed.length === 0 ? 0 : spacing.md }}>
          {games && listed.length === 0 ? <Text style={{ marginBottom: spacing.md, fontSize: fontSize.md, color: colors.mutedForeground }}>{GAMES_MESSAGES.noGames}</Text> : null}
          <WowForeverCard />
        </View>
      }
      ListHeaderComponent={<StaleDataBanner isShown={Boolean(error) && Boolean(games)} style={{ marginBottom: spacing.md }} />}
      contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
      data={listed}
      keyExtractor={(game) => game.id}
      refreshControl={refreshControl}
      renderItem={({ item }) => <GameCard name={item.name} onPress={() => open(item)} tagline={phoneGameTagline(item)} />}
      style={{ backgroundColor: colors.background }}
      testID="games-list"
    />
  );
}
