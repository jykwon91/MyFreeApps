import type { MobSpot } from "../recipeSources";

/** Another zone the herb grows in, after the best one. */
export interface HerbOtherZone {
  zoneName: string;
  /** Classic spawn points of the herb in that zone. */
  count: number;
}

/** One herb to pick for gold: what it sells for, and the zone with the most of it you can safely go to. */
export interface HerbGoldRow {
  itemId: number;
  name: string;
  /** The skill that opens it (Forever's Lock). */
  requires: number;
  /** Auction-house market value of one, in copper; undefined = nobody is selling it, never 0. */
  copper: number | undefined;
  /** Units for sale at the auction house; null with no price. */
  forSale: number | null;
  /** Where it's densest: subzone and coordinates for Directions. */
  spot: MobSpot;
  /** Classic spawn points of it in that zone. */
  count: number;
  /** The zone's level range in Forever, when known. */
  levels: readonly [number, number] | null;
  /** The next best zones. */
  others: readonly HerbOtherZone[];
}
