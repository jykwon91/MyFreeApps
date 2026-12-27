import type { QuestSource } from "../recipeSources";
import type { CraftReagent } from "../crafting";

/** One Classic quest that teaches a specialization, for your faction. */
export interface SpecQuest {
  id: number;
  skill: number;
  level: number;
  /** What you hand in. */
  items: readonly CraftReagent[];
  quest: QuestSource;
}
