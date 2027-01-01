import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { ZoneGroup } from "@mygamingassistant/api-client/types/zoneGroup";

/** One zone's lineups as the map board's list takes them: the group, with its lineups also as `data`. */
export interface LineupSection extends ZoneGroup {
  data: Lineup[];
}
