import { PROVENANCE_DETAIL } from "../../data/provenance/provenanceLabels";
import { questProvenance } from "./questProvenance";
import type { ChangeFileEntry } from "../../types/changes/changeFileEntry";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

/**
 * A feed row's badge: the Forever game files, "Seen in game" + date for quests named from our own client cache,
 * or Official for talents (the live trees, from Blizzard's Game Data API).
 */
export function changeProvenance(entry: Pick<ChangeFileEntry, "provenance" | "seenOn">): ProvenanceTag {
  if (entry.provenance === "seen") return questProvenance(entry.seenOn ?? null);
  if (entry.provenance === "published") return { provenance: PROVENANCE.published, detail: PROVENANCE_DETAIL.liveTalents };
  return { provenance: PROVENANCE.client };
}
