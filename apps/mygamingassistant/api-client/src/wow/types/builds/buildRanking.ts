import type { GearRanking } from "../gearRanking";
import type { PlaceSeeker } from "./placeSeeker";
import type { SlotChoices } from "./slotChoices";

export interface BuildRanking {
  /** Null until the item data is ready, and with no level. */
  ranking: GearRanking | null;
  choices: readonly SlotChoices[];
  /** Null with no level. */
  seeker: PlaceSeeker | null;
  /** Under level 60: the leveling table. */
  leveling: boolean;
}
