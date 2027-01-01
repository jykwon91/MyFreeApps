import type { WorldPoint } from "@mygamingassistant/api-client/wow/types/worldMap";

/** The spot a link names, drawn as its own pin with its name. */
export interface MapLinkPin {
  world: WorldPoint;
  label: string;
}
