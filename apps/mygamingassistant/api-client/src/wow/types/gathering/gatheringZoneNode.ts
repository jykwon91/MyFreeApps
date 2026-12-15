import type { ItemRef } from "../itemRef";

/** A herb or ore found in a zone. */
export interface GatheringZoneNode extends ItemRef {
  /** The skill it takes to gather. */
  requires: number;
  /** The skill it takes, when that's more than yours (with none typed, the zone's); null = you can gather it. */
  needs: number | null;
}
