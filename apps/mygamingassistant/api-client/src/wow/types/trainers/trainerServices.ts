import type { TrainerServiceRow } from "./trainerServiceRow";
import type { TrainerZone } from "./trainerZone";

/** The World Map's service NPCs and zones, loaded for the trainers page. */
export interface TrainerServices {
  rows: readonly TrainerServiceRow[];
  zones: readonly TrainerZone[];
}
