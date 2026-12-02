import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import type { Game, GameMap } from "@mygamingassistant/api-client/types/game";
import { packageSideLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { isUuid } from "@platform/core/utils/isUuid";
import { PACKAGE_PARAM, PACKAGE_SIDES } from "../constants/packages";
import type { PackageFilterChip } from "../types/PackageFilterChip";
import type { PackageFilters } from "../types/PackageFilters";
import type { PackageRouteParams } from "../types/PackageRouteParams";
import type { RawParam } from "../types/RawParam";

export const NO_PACKAGE_FILTERS: PackageFilters = { gameId: "", mapId: "", side: "" };

/** A companion game (WoW Forever) has no maps or lineups, so it is never a package's game. */
export function isLineupGame(game: Game): boolean {
  return game.kind !== "companion";
}

export function hasPackageFilter(filters: PackageFilters): boolean {
  return Boolean(filters.gameId || filters.mapId || filters.side);
}

/** How many of the sheet's filters (map and side) are on. */
export function sheetFilterCount(filters: PackageFilters): number {
  return Number(Boolean(filters.mapId)) + Number(Boolean(filters.side));
}

function firstValue(param: RawParam): string {
  return (Array.isArray(param) ? param[0] : param) ?? "";
}

/** The filters a screen's address names. Anything that isn't an id or a side is ignored, so a mangled link shows every package. */
export function parsePackageParams(params: Partial<Record<keyof PackageRouteParams, RawParam>>): PackageFilters {
  const game = firstValue(params[PACKAGE_PARAM.game]);
  if (!isUuid(game)) return NO_PACKAGE_FILTERS;
  const map = firstValue(params[PACKAGE_PARAM.map]);
  const side = PACKAGE_SIDES.find((each) => each === firstValue(params[PACKAGE_PARAM.side]));
  return { gameId: game, mapId: isUuid(map) ? map : "", side: side ?? "" };
}

/** The address params for some filters; each one that is off is undefined, which removes it from the address. */
export function toPackageParams(filters: PackageFilters): PackageRouteParams {
  return { [PACKAGE_PARAM.game]: filters.gameId || undefined, [PACKAGE_PARAM.map]: filters.mapId || undefined, [PACKAGE_PARAM.side]: filters.side || undefined };
}

/** Once the games and the game's maps have loaded, a game or map the address names that doesn't exist is dropped. */
export function knownPackageFilters(filters: PackageFilters, games: readonly Game[] | undefined, maps: readonly GameMap[] | undefined): PackageFilters {
  if (games && filters.gameId && !games.some((game) => game.id === filters.gameId)) return NO_PACKAGE_FILTERS;
  if (maps && filters.mapId && !maps.some((map) => map.id === filters.mapId)) return { ...filters, mapId: "" };
  return filters;
}

/** Picking a game starts over: its maps and its side names are its own. An empty id is "All games". */
export function withGame(filters: PackageFilters, gameId: string): PackageFilters {
  return gameId === filters.gameId ? filters : { gameId, mapId: "", side: "" };
}

/** Picking the chosen map again clears it. */
export function toggleMap(filters: PackageFilters, mapId: string): PackageFilters {
  return { ...filters, mapId: filters.mapId === mapId ? "" : mapId };
}

/** Picking the chosen side again clears it. */
export function toggleSide(filters: PackageFilters, value: string): PackageFilters {
  const side = PACKAGE_SIDES.find((each) => each === value && each !== filters.side);
  return { ...filters, side: side ?? "" };
}

export function sideOptions(game: Game | undefined): ChipOption[] {
  return PACKAGE_SIDES.map((side) => ({ value: side, label: packageSideLabel(side, game) }));
}

/** The map and side filters that are on, as removable chips. A map's chip waits for its name, never showing its id. */
export function packageFilterChips(filters: PackageFilters, game: Game | undefined, maps: readonly GameMap[] | undefined): PackageFilterChip[] {
  const mapName = maps?.find((map) => map.id === filters.mapId)?.name;
  return [
    ...(filters.mapId && mapName ? [{ kind: "map" as const, value: filters.mapId, label: mapName }] : []),
    ...(filters.side ? [{ kind: "side" as const, value: filters.side, label: packageSideLabel(filters.side, game) }] : []),
  ];
}
