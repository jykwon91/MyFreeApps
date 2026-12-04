import type { PlaceKind } from "./placeKind";

/** Kinds that mean you can't go and get the item. */
export type UngettableKind = Extract<PlaceKind, "unknown" | "raid" | "closed">;
