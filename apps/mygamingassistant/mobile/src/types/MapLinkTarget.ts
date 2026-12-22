import type { MapPoi, WorldPoint } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";

/** Where a `?npc=` / `?to=` link points on the map. */
export type MapLinkTarget =
  | { kind: "npc"; poi: MapPoi; fit: MapFit | null }
  /** `pin`: the spot, when the link names one (a place's centre is no spot). */
  | { kind: "place"; fit: MapFit; pin: { world: WorldPoint; label: string } | null }
  /** An NPC not among the services and quest givers, until the NPC index is in. */
  | { kind: "waiting" }
  | { kind: "missing" };
