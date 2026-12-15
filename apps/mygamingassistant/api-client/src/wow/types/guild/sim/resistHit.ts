import type { ResistOverTime } from "./resistOverTime";

/** One boss spell in a resistance fight, as `data/guild/resistFights.json` gives it. */
export interface ResistHit {
  spellId: number;
  name: string;
  /** `tank`: only a member the boss swings at. */
  who: "everyone" | "tank";
  min: number;
  max: number;
  /** On a timer: seconds between casts, and when the first lands. */
  everySeconds?: number;
  firstAtSeconds?: number;
  /** On every melee blow of the boss's that lands on the member. */
  onMeleeHit?: boolean;
  /** Ticks after the hit; a new hit replaces the old one's. */
  overTime?: ResistOverTime;
  /** Where the damage comes from. */
  source: string;
  /** Where the timing comes from. */
  cadence: string;
}
