import type { PackageDetailsParts } from "../types/PackageDetailsParts";

/** "Ascent · Attack · 4 lineups": what a package is for and how much it holds. */
export function packageDetails({ gameName, mapName, sideLabel, lineupCount }: PackageDetailsParts): string {
  const count = `${lineupCount} lineup${lineupCount === 1 ? "" : "s"}`;
  return [gameName, mapName, sideLabel, count].filter(Boolean).join(" · ");
}
