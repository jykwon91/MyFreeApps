import type { Lineup, MapZone, ZoneDensity } from "@mygamingassistant/api-client/types/game";
import type { MinimapPinMode } from "./MinimapPinMode";

/** What the full-screen minimap shows: the map's zones with how many lineups each has, and the lineups pinned on it. */
export interface MinimapPinsView {
  zones: readonly MapZone[];
  density: ZoneDensity | undefined;
  /** The counts are loading, loaded or failed. */
  densityStatus: "loading" | "ready" | "failed";
  lineups: readonly Lineup[];
  pinMode: MinimapPinMode | null;
  /** The zone the board is narrowed to, or null. */
  activeZoneSlug: string | null;
  /** The lineup the board was opened on, whose pins stand out. */
  focusedLineupId: string | null;
}
