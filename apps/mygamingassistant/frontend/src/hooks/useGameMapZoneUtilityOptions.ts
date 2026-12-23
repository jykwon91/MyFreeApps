import { useGetMapDetailQuery, useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useLineupGames } from "@/hooks/useLineupGames";
import type { GameMapZoneUtilityOptions } from "@/types/lineup/gameMapZoneUtilityOptions";

/**
 * Resolve the option lists of the game → map → zones/utility cascade from the
 * chosen game and map ids. Shared by every form that renders
 * `GameMapZoneUtilitySelector`.
 */
export function useGameMapZoneUtilityOptions(
  gameId: string,
  mapId: string,
): GameMapZoneUtilityOptions {
  const { data: games } = useLineupGames();
  const selectedGame = games?.find((g) => g.id === gameId) ?? null;
  const gameSlug = selectedGame?.slug ?? "";

  const { data: maps, isFetching: isMapsFetching = false } = useGetMapsQuery(gameSlug, {
    skip: !gameSlug,
  });
  const selectedMap = maps?.find((m) => m.id === mapId) ?? null;
  const mapSlug = selectedMap?.slug ?? "";

  const { data: mapDetail, isFetching: isMapDetailFetching = false } = useGetMapDetailQuery(
    { gameSlug, mapSlug },
    { skip: !gameSlug || !mapSlug },
  );

  return {
    games,
    maps,
    zones: mapDetail?.zones ?? [],
    utilityTypes: mapDetail?.utility_types ?? [],
    selectedGame,
    selectedMap,
    hasMapDetail: !!mapDetail,
    isMapsFetching,
    isMapDetailFetching,
  };
}
