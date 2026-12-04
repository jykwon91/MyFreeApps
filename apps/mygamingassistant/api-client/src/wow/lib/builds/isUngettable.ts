import type { PlaceKind } from "../../types/builds/placeKind";
import type { UngettableKind } from "../../types/builds/ungettableKind";

export function isUngettable(kind: PlaceKind): kind is UngettableKind {
  return kind === "unknown" || kind === "raid" || kind === "closed";
}
