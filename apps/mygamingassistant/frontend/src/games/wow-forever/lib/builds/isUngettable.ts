import type { PlaceKind } from "@/games/wow-forever/types/builds/placeKind";
import type { UngettableKind } from "@/games/wow-forever/types/builds/ungettableKind";

export function isUngettable(kind: PlaceKind): kind is UngettableKind {
  return kind === "unknown" || kind === "raid" || kind === "closed";
}
