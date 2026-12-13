import type { Faction } from "../worldMap";

/** An NPC or object with the side it serves (Classic data); null when the data names no side for it. */
export interface Sided {
  side: Faction | null;
}
