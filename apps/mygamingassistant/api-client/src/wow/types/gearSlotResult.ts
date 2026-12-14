import type { GearSlotGroup } from "./gearSlotGroup";
import type { NextGearUpgrade } from "./nextGearUpgrade";
import type { RankedGearItem } from "./rankedGearItem";

/** One slot card: its top items, and what the page says around them. */
export interface GearSlotResult {
  group: GearSlotGroup;
  top: readonly RankedGearItem[];
  /** Leveling only: the first clearly better item you can get at a higher level. */
  nextUpgrade: NextGearUpgrade | null;
  /** Level 60 only: epics with no known source — may be raid loot, shown apart. */
  unknownEpics: readonly RankedGearItem[];
}
