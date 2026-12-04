import type { PlacedPick } from "./placedPick";
import type { PlaceKind } from "./placeKind";

/** One trip: everything on the list you get from the same place the same way. */
export interface PlaceGroup {
  kind: PlaceKind;
  place: string;
  picks: readonly PlacedPick[];
}
