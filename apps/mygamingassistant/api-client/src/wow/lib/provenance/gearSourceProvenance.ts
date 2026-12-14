import type { SourceChipKind } from "../../gear/gearSourceText";
import { PROVENANCE, type Provenance } from "../../types/provenance/provenance";

const GEAR_SOURCE_PROVENANCE: Readonly<Record<SourceChipKind, Provenance | null>> = {
  crafted: PROVENANCE.client,
  quest: PROVENANCE.classic,
  drop: PROVENANCE.noSource,
  unknown: null,
};

/** Where a Best gear source comes from: recipes are in the Forever game files, quests are Classic data, and boss drops have no Forever table. Unknown has none. */
export function gearSourceProvenance(kind: SourceChipKind): Provenance | null {
  return GEAR_SOURCE_PROVENANCE[kind];
}
