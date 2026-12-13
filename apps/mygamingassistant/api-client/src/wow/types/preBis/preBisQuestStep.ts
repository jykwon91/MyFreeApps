import type { QuestObjective } from "../dungeons/questObjective";
import type { PreBisSpot } from "./preBisWay";
import type { ProvenanceTag } from "../provenance/provenanceTag";

/** One quest of a chain, in the order you do them. */
export interface PreBisQuestStep {
  questId: number;
  title: string;
  /** Whether Forever has this quest. */
  proof: ProvenanceTag;
  minLevel: number;
  giver: { name: string; spot: PreBisSpot | null; insideDungeon: boolean } | null;
  objectives: readonly QuestObjective[];
  turnIn: { name: string; spot: PreBisSpot | null } | null;
  /** The dungeon it has to be done in, or null when it's out in the world. */
  instanceId: number | null;
}
