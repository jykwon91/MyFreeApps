import { skipToken } from "@reduxjs/toolkit/query";
import { useGetMapsQuery } from "../store/gamesApi";
import type { Game, LineupPackage } from "../types/game";
import type { PackageMapLookup } from "../types/packageMapLookup";

/**
 * A package's own map, from its game's maps (one request shared by every package of that game).
 * `game` is undefined while the games load, and null once they have and the package's game isn't among them.
 */
export function usePackageMap(pkg: LineupPackage, game: Game | null | undefined): PackageMapLookup {
  const { data: maps, isError } = useGetMapsQuery(game?.slug ?? skipToken);
  const map = maps?.find((each) => each.id === pkg.map_id);
  return { map, failed: game === null || (map === undefined && (isError || maps !== undefined)) };
}
