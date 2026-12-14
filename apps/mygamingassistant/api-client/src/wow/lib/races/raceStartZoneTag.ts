import { PROVENANCE_DETAIL } from "../../data/provenance/provenanceLabels";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";
import type { RaceStartZone } from "../../types/races/raceStartZone";
import { CLASSIC_TAG } from "../../data/provenance/provenanceTags";

/** Where a starting zone's claim comes from: Classic data, or Unconfirmed for a race Classic doesn't have. */
export function raceStartZoneTag(zone: Pick<RaceStartZone, "basis">): ProvenanceTag {
  if (zone.basis === "classic") return CLASSIC_TAG;
  return { provenance: PROVENANCE.unconfirmed, detail: PROVENANCE_DETAIL.newRaceStart };
}
