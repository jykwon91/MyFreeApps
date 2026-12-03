import type { WowClassId } from "@/games/wow-forever/data/classes";
import type { PlaystyleId } from "@/games/wow-forever/types/builds/playstyleId";

/** One choice on the Playstyle builds page, and what it says about itself. */
export interface Playstyle {
  id: PlaystyleId;
  label: string;
  /** Null = every class. */
  classes: readonly WowClassId[] | null;
  summary: string;
  /** What you give up by gearing this way. */
  tradeoff: string;
  /** Stats in the order they matter, in words. */
  priority: readonly string[];
}
