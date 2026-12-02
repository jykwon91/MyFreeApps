import { useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import type { Game, LineupPackage } from "@mygamingassistant/api-client/types/game";
import { skipToken } from "@reduxjs/toolkit/query";

/** The name of a package's map, from the game's maps (shared by every card of that game). Undefined until they load. */
export function usePackageMapName(pkg: LineupPackage, game: Game | undefined): string | undefined {
  const { data: maps } = useGetMapsQuery(game?.slug ?? skipToken);
  return maps?.find((map) => map.id === pkg.map_id)?.name;
}
