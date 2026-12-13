import type { PlacedStop } from "../../lib/preBis/preBisRoute";

/** One leg of the trip: a dungeon run with its pickups and turn-ins, or the errands out in the world. */
export interface PreBisItinerary {
  title: string;
  stops: readonly PlacedStop[];
}
