import type { DungeonBoss } from "./dungeonBoss";

/** A boss and the part of a split dungeon it's in; `section` is null when the dungeon isn't split. */
export interface SectionedBoss {
  boss: DungeonBoss;
  section: string | null;
}
