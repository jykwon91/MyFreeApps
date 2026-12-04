import type { ASK_CARD } from "../../data/ask/askCardKinds";
import type { AskPlaceRow } from "./askPlaceRow";

/** `find_places`: zones, towns and buildings by name. */
export interface AskPlacesCard {
  kind: typeof ASK_CARD.places;
  query: string;
  rows: AskPlaceRow[];
}
