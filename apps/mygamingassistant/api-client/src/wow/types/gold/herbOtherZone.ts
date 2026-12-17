import type { MobSpot } from "../recipeSources";

/** Another spot the herb grows, after the best one: its own subzone and coordinates for Directions. */
export interface HerbOtherZone {
  spot: MobSpot;
  /** Classic spawn points of the herb in that zone. */
  count: number;
}
