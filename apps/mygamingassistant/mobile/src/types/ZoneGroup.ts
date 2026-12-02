import type { Lineup } from "@mygamingassistant/api-client/types/game";

/** The lineups that land in one target zone, in the order the board shows them. */
export interface ZoneGroup {
  zoneName: string;
  zoneSlug: string;
  lineups: Lineup[];
}
