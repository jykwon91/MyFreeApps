import type { MapPoi } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import type { MapLinkPin } from "./MapLinkPin";

/** Where a `?npc=` / `?to=` link points on the map. */
export type MapLinkTarget =
  | { kind: "npc"; poi: MapPoi; fit: MapFit | null }
  /** `pin`: the spot, when the link names one (a place's centre is no spot). */
  | { kind: "place"; fit: MapFit; pin: MapLinkPin | null }
  /** An NPC not among the services and quest givers, until the NPC index is in. */
  | { kind: "waiting" }
  /** The NPC index didn't load, so the link's NPC can't be looked for: it can be tried again. */
  | { kind: "failed" }
  | { kind: "missing" };
