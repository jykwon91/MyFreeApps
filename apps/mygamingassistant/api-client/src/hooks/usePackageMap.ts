import { skipToken } from "@reduxjs/toolkit/query";
import { useGetMapsQuery } from "../store/gamesApi";
import type { Game, LineupPackage } from "../types/game";
import type { PackageMapLookup } from "../types/packageMapLookup";

/** A package's own map, from its game's maps (one request shared by every package of that game). */
export function usePackageMap(pkg: LineupPackage, game: Game | undefined): PackageMapLookup {
  const { data: maps, isError } = useGetMapsQuery(game?.slug ?? skipToken);
  const map = maps?.find((each) => each.id === pkg.map_id);
  return { map, failed: map === undefined && (isError || maps !== undefined) };
}
