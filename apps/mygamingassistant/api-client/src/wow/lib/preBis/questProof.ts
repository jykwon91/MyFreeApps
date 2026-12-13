import { PRE_BIS_QUEST_PROOF_DETAIL as DETAIL } from "../../data/preBis/preBisProofTags";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ForeverQuestSources } from "../../types/preBis/foreverQuestSources";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";
import { questProvenance } from "../provenance/questProvenance";

type Pair = readonly [number, number];

function seenRow(sources: ForeverQuestSources, questId: number) {
  for (const file of sources.seen) {
    const row = file.quests[String(questId)];
    if (!row) continue;
    const field = <T,>(column: string) => row[file.columns.indexOf(column)] as T;
    return { seenOn: field<string>("seenOn"), rewards: [...field<Pair[]>("rewards"), ...field<Pair[]>("choices")].map(([id]) => id) };
  }
  return null;
}

/**
 * How sure we are about a Classic quest in Forever: with an item id, that it
 * rewards that item; with null, only that the quest exists.
 */
export function questProof(sources: ForeverQuestSources, questId: number, itemId: number | null): ProvenanceTag {
  const seen = seenRow(sources, questId);
  if (seen && (itemId === null || seen.rewards.includes(itemId))) return questProvenance(seen.seenOn);
  const listed = sources.api.quests[String(questId)];
  if (listed && itemId === null) return { provenance: PROVENANCE.client, detail: DETAIL.apiQuest };
  if (itemId !== null && listed?.includes(itemId)) return { provenance: PROVENANCE.client, detail: DETAIL.apiReward };
  return { provenance: PROVENANCE.classic, detail: itemId === null ? DETAIL.classicQuest : DETAIL.classicReward };
}
