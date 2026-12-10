import type { DungeonBoss } from "./dungeonBoss";

/** A part of a dungeon and its bosses in run order; the last one may be the bosses we couldn't place. */
export interface DungeonSection {
  name: string;
  bosses: readonly DungeonBoss[];
}
