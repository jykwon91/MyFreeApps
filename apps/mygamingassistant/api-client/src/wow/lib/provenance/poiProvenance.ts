import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";
import { POI_SOURCE, type MapPoi } from "../../types/worldMap";
import { CLASSIC_TAG } from "../../data/provenance/provenanceTags";

/** A World Map location's badge: captured in Forever by the addon → Seen in game (with its date), else Classic data. */
export function poiProvenance(poi: Pick<MapPoi, "source" | "capturedAt">): ProvenanceTag {
  if (poi.source === POI_SOURCE.gameFiles) return { provenance: PROVENANCE.client };
  if (poi.source !== POI_SOURCE.captured) return CLASSIC_TAG;
  const date = poi.capturedAt ? new Date(poi.capturedAt).toLocaleDateString() : undefined;
  return { provenance: PROVENANCE.seen, date };
}
