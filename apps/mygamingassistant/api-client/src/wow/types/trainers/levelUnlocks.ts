import type { LevelUnlock } from "./levelUnlock";

/** Everything a class can learn at one level. */
export interface LevelUnlocks {
  level: number;
  unlocks: readonly LevelUnlock[];
}
