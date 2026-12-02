interface PackageDetailsParts {
  /** Left out where the game is already clear, such as under a game filter. */
  gameName?: string;
  /** Left out while the map's name loads. */
  mapName?: string;
  sideLabel: string;
  lineupCount: number;
}

/** "Ascent · Attack · 4 lineups": what a package is for and how much it holds. */
export function packageDetails({ gameName, mapName, sideLabel, lineupCount }: PackageDetailsParts): string {
  const count = `${lineupCount} lineup${lineupCount === 1 ? "" : "s"}`;
  return [gameName, mapName, sideLabel, count].filter(Boolean).join(" · ");
}
