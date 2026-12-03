import type { PlaceKind } from "@/games/wow-forever/types/builds/placeKind";

/** The most practical way to get one item: where to go and what to do there. */
export interface ItemPlace {
  kind: PlaceKind;
  /** The group heading: a dungeon, a zone, a profession. */
  place: string;
  detail: string;
}
