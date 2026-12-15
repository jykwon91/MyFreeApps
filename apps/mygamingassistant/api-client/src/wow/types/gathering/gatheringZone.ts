import type { GatheringZoneNode } from "./gatheringZoneNode";
import type { MobSpot } from "../recipeSources";

/** A zone worth gathering in now, ranked for your faction, skill and level. */
export interface GatheringZone {
  zoneId: number;
  zoneName: string;
  /** Classic spawn points of the nodes that rank the zone at `skill`. */
  count: number;
  /** Classic spawn points of every node of the profession in the zone, whatever skill they take. */
  totalCount: number;
  /** Of `totalCount`, the spawn points of nodes that take no more than `skill`. */
  pickableCount: number;
  /** The skill the zone was ranked for. */
  skill: number;
  /** The guide's nodes found here, lowest skill first (Copper, Tin), the locked ones marked. */
  nodes: readonly GatheringZoneNode[];
  /** Where the busiest node you can gather is densest — Directions go here. */
  spot: MobSpot;
  /** The zone's level range in Forever (`zones.json`), when known. */
  levels: readonly [number, number] | null;
  /** The zone's mobs are above your level — listed after the zones that fit. */
  aboveYou: boolean;
}
