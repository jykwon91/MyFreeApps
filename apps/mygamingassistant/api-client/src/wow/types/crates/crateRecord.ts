import type { CrateBundle } from "./crateBundle";
import type { CrateQuality } from "./crateQuality";
import type { CrateTier } from "./crateTier";

/** One Waylaid Crate as the data file lists it. */
export interface CrateRecord {
  /** The crate item's id. */
  id: number;
  /** The full name, "Waylaid Crate: Journeyman Herbs". */
  name: string;
  tier: CrateTier;
  /** Blizzard's item quality; with the tier it fixes how many rewards the crate pays. */
  quality: CrateQuality;
  /** In game order. */
  bundles: CrateBundle[];
}
