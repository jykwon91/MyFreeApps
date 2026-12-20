import type { MobSpot } from "../recipeSources";
import type { HerbOtherZone } from "./herbOtherZone";
import type { HerbVerdict } from "./herbVerdict";

/** One herb to pick for gold: what it sells for, and the zone with the most of it you can safely go to. */
export interface HerbGoldRow {
  itemId: number;
  name: string;
  /** Auction-house market value of one, in copper; undefined = nobody is selling it, never 0. */
  copper: number | undefined;
  /** Cheapest listing of one right now, in copper; undefined with no price. Falls first in a crash. */
  cheapest: number | undefined;
  /** Worth the trip or not; null when prices didn't load (no verdict is better than a wrong one). */
  verdict: HerbVerdict | null;
  /** Units for sale at the auction house; null with no price. */
  forSale: number | null;
  /** Where it's densest: subzone and coordinates for Directions. */
  spot: MobSpot;
  /** Classic spawn points of it in that zone. */
  count: number;
  /** The zone's level range in Forever, when known. */
  levels: readonly [number, number] | null;
  /** The next best zones, each with its own spot. */
  others: readonly HerbOtherZone[];
}
