import type { QuestObjective } from "../dungeons/questObjective";
import type { PreBisSpot } from "./preBisWay";

/** One quest of a chain, in the order you do them. */
export interface PreBisQuestStep {
  questId: number;
  title: string;
  minLevel: number;
  giver: { name: string; spot: PreBisSpot | null; insideDungeon: boolean } | null;
  objectives: readonly QuestObjective[];
  turnIn: { name: string; spot: PreBisSpot | null } | null;
  /** The dungeon it has to be done in, or null when it's out in the world. */
  instanceId: number | null;
}
