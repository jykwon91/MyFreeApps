import type { PlacedPick } from "@/games/wow-forever/types/builds/placedPick";
import type { PlaceKind } from "@/games/wow-forever/types/builds/placeKind";

/** One trip: everything on the list you get from the same place the same way. */
export interface PlaceGroup {
  kind: PlaceKind;
  place: string;
  picks: readonly PlacedPick[];
}
