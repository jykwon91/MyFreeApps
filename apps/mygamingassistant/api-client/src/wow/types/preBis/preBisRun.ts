import type { InstanceInfo } from "../itemPages/instanceInfo";
import type { ProvenanceTag } from "../provenance/provenanceTag";

/** Everything wanted from one dungeon, to do in one visit. */
export interface PreBisRun {
  instance: InstanceInfo;
  /** Items that drop from a boss or mob inside. */
  drops: readonly { slot: string; itemId: number; name: string; mob: string; chance: number }[];
  /** Quests whose work is inside, to pick up before going. */
  /** One entry per quest, with every wanted item it rewards. */
  quests: readonly { questId: number; title: string; rewards: readonly { slot: string; itemId: number; name: string; proof: ProvenanceTag }[] }[];
  /** Recipes for wanted crafted items and enchants that drop inside. */
  recipes: readonly { forName: string; itemId: number; name: string; mob: string; chance: number }[];
  /** How many different slots this run can upgrade. */
  slots: number;
}
