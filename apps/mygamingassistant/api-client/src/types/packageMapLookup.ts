import type { GameMap } from "./game";

/** A package's map: undefined while the game's maps load, `failed` when they didn't load or don't include it. */
export interface PackageMapLookup {
  map: GameMap | undefined;
  failed: boolean;
}
