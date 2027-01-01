import type { Game, GameMap, MapZone, UtilityType } from "@mygamingassistant/api-client/types/game";

/** Option lists and loading state for the cascade, resolved from a value's ids. */
export interface GameMapZoneUtilityOptions {
  /** `undefined` until the games query resolves. */
  games: Game[] | undefined;
  /** `undefined` until the maps query resolves (or while no game is chosen). */
  maps: GameMap[] | undefined;
  zones: MapZone[];
  utilityTypes: UtilityType[];
  selectedGame: Game | null;
  selectedMap: GameMap | null;
  /** True once the map's zones/utility catalog has loaded. */
  hasMapDetail: boolean;
  isMapsFetching: boolean;
  isMapDetailFetching: boolean;
}
