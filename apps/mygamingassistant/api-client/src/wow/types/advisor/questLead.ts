import type { ProvenanceTag } from "../provenance/provenanceTag";
import type { ApiQuest } from "./apiQuest";
import type { QuestLeadStep } from "./questLeadStep";

/** A quest that rewards an item better than what the character wears. */
export interface QuestLead {
  itemId: number;
  /** How sure we are Forever's quest gives this item. */
  proof: ProvenanceTag;
  /** The quest's line, first step first, ending with the rewarding quest. */
  steps: readonly QuestLeadStep[];
  /** The rewarding quest's requirements; null when Blizzard's API doesn't list it. */
  api: ApiQuest | null;
}
