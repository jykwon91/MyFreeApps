import type { Rare } from "./rare";
import type { RareZone } from "./rareZone";

/** The rares finder's data, decoded. */
export interface RaresData {
  /** Lowest level first; rares with no level last, then by name. */
  rares: readonly Rare[];
  /** Every zone a rare spawns in, by name. */
  zones: readonly RareZone[];
}
