export interface PackageDetailsParts {
  /** Left out where the game is already clear, such as under a game filter. */
  gameName?: string;
  /** Left out while the map's name loads. */
  mapName?: string;
  sideLabel: string;
  lineupCount: number;
}
