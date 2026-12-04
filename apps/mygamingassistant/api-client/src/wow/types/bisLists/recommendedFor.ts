import type { BisListPhase } from "../../data/bisLists/bisListPhases";
import type { WowClassId } from "../../data/classes";
import type { PlayerFaction } from "../worldMap";

/** Who a new list's recommended picks are for. */
export interface RecommendedFor {
  classId: WowClassId;
  specId: string;
  phase: BisListPhase;
  /** Leveling lists only: the level the picks are for. */
  level: number;
  faction: PlayerFaction;
}
