import type { LineupPackage } from "@mygamingassistant/api-client/types/game";

/** What narrows the package list. An empty string is "no filter", as on the website's selects. */
export interface PackageFilters {
  gameId: string;
  mapId: string;
  side: LineupPackage["side"] | "";
}
