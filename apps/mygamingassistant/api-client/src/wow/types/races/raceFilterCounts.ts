import type { RaceFaction } from "./raceFaction";
import type { RacialStatus } from "./racialStatus";

/** What each filter chip would show if picked, with the other filters as they are. */
export interface RaceFilterCounts {
  /** Races per faction. */
  faction: Readonly<Record<RaceFaction, number>>;
  /** Racials per status. */
  status: Readonly<Record<RacialStatus, number>>;
  /** Racials Forever changed, added or removed. */
  changed: number;
}
