import { useGetGamesQuery, useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupQuery } from "@mygamingassistant/api-client/store/lineupsApi";
import { EmptyState, goBackOr, useRefresh } from "@platform/mobile";
import { Stack } from "expo-router";
import { GAMES_MESSAGES, LINEUP_MESSAGES, MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import { LINEUP_DETAIL_MESSAGES } from "../../constants/lineupDetail";
import { isNotFound } from "../../utils/apiErrors";
import { lineupHeading } from "../../utils/lineupLabels";
import LineupDetailBody from "./LineupDetailBody";
import LineupDetailSkeleton from "./LineupDetailSkeleton";

interface LineupDetailProps {
  /** The lineup's id, already known to be well formed. */
  id: string;
}

/** A lineup, opened from a map's list or a link shared from the website: loads it and shows it, or says why it can't. */
export default function LineupDetail({ id }: LineupDetailProps) {
  const lineupQuery = useGetLineupQuery(id);
  const lineup = lineupQuery.data;
  // The game gives the side its own name; the map gives the subtitle. Neither is needed to show the lineup, so neither blocks it.
  const { data: games } = useGetGamesQuery();
  const game = games?.find((each) => each.id === lineup?.game_id);
  const { data: maps } = useGetMapsQuery(game?.slug ?? "", { skip: !game });
  const mapName = maps?.find((each) => each.id === lineup?.map_id)?.name;
  const { refresh, refreshControl, isRefreshing } = useRefresh(() => lineupQuery.refetch(), lineupQuery.error);

  const header = <Stack.Screen options={{ headerShown: true, title: lineup ? lineupHeading(lineup) : LINEUP_DETAIL_MESSAGES.fallbackTitle }} />;

  if (isNotFound(lineupQuery.error)) {
    return (
      <>
        {header}
        <EmptyState
          action={{ label: LINEUP_MESSAGES.backToGames, onPress: () => goBackOr("/") }}
          body={LINEUP_MESSAGES.notFoundBody}
          heading={LINEUP_MESSAGES.notFoundHeading}
        />
      </>
    );
  }
  if (lineupQuery.isFetching && !lineup && !isRefreshing) {
    return (
      <>
        {header}
        <LineupDetailSkeleton />
      </>
    );
  }
  if (!lineup) {
    return (
      <>
        {header}
        <EmptyState
          action={{ label: MAP_BOARD_MESSAGES.retry, loadingText: MAP_BOARD_MESSAGES.retrying, onPress: refresh }}
          body={GAMES_MESSAGES.checkConnection}
          heading={LINEUP_DETAIL_MESSAGES.loadFailed}
        />
      </>
    );
  }
  return (
    <>
      {header}
      <LineupDetailBody game={game} isStale={Boolean(lineupQuery.error)} lineup={lineup} mapName={mapName} refreshControl={refreshControl} />
    </>
  );
}
