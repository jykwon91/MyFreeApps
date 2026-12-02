import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import type { Game, LineupPackage } from "@mygamingassistant/api-client/types/game";
import { sideLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { PACKAGE_SIDES } from "../constants/packages";
import type { PackageFilters } from "../types/PackageFilters";

export const NO_PACKAGE_FILTERS: PackageFilters = { gameId: "", mapId: "", side: "" };

/** A companion game (WoW Forever) has no maps or lineups, so it is never a package's game. */
export function isLineupGame(game: Game): boolean {
  return game.kind !== "companion";
}

export function hasPackageFilter(filters: PackageFilters): boolean {
  return Boolean(filters.gameId || filters.mapId || filters.side);
}

/** Picking a chip selects it; picking the selected one clears it. */
export function toggleValue<T extends string>(current: T | "", value: T): T | "" {
  return current === value ? "" : value;
}

/** A new game starts over: its maps and its side names are its own. */
export function withGame(filters: PackageFilters, gameId: string): PackageFilters {
  return { gameId: toggleValue(filters.gameId, gameId), mapId: "", side: "" };
}

/** The sides as the game names them, and "Any (both)" for a package that suits either. */
export function sideOptions(game: Game | undefined): ChipOption[] {
  return PACKAGE_SIDES.map((side) => ({ value: side, label: side === "any" ? "Any (both)" : sideLabel(side, game) }));
}

export function packageSideLabel(side: LineupPackage["side"], game: Game | undefined): string {
  return side === "any" ? "Any side" : sideLabel(side, game);
}

export function lineupCountLabel(count: number): string {
  return `${count} lineup${count === 1 ? "" : "s"}`;
}
