import { NO_SOURCE_LOOT_TAG } from "../../data/provenance/noSourceTags";
import { CLASSIC_TAG } from "../../data/provenance/provenanceTags";
import type { SourceChipKind } from "../../gear/gearSourceText";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

const GEAR_SOURCE_TAG: Readonly<Record<SourceChipKind, ProvenanceTag | null>> = {
  crafted: { provenance: PROVENANCE.client },
  quest: CLASSIC_TAG,
  drop: NO_SOURCE_LOOT_TAG,
  unknown: null,
};

/** Where a Best gear source comes from: recipes are in the Forever game files, quests are Classic data, and boss drops have no Forever table. Unknown has none. */
export function gearSourceProvenance(kind: SourceChipKind): ProvenanceTag | null {
  return GEAR_SOURCE_TAG[kind];
}
