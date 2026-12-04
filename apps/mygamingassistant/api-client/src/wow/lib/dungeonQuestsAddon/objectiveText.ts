import { OBJECTIVE_VERB } from "../../data/dungeonQuestsAddon/objectiveVerb";
import type { QuestObjective } from "../../types/dungeons/questObjective";

/** "Kill Edwin VanCleef", "Collect 10 Red Silk Bandana", as the addon's "Next:" line lists them. */
export function objectiveText(o: QuestObjective): string {
  return `${OBJECTIVE_VERB[o.kind]} ${o.count > 1 ? `${o.count} ` : ""}${o.name}`;
}
