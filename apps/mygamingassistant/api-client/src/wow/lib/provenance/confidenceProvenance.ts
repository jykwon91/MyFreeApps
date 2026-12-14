import { PROVENANCE_DETAIL } from "../../data/provenance/provenanceLabels";
import { NO_SOURCE_ROUTE_TAG, NO_SOURCE_RULE_TAG } from "../../data/provenance/provenanceTags";
import type { Confidence } from "../../data/professions/professionTypes";
import { CONFIDENCE_BASIS, type ConfidenceBasis } from "../../types/confidenceBasis";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

const BASIS_TAG: Readonly<Record<ConfidenceBasis, ProvenanceTag>> = {
  [CONFIDENCE_BASIS.beta]: { provenance: PROVENANCE.unconfirmed, detail: PROVENANCE_DETAIL.betaReport },
  [CONFIDENCE_BASIS.classic]: NO_SOURCE_ROUTE_TAG,
  [CONFIDENCE_BASIS.classicRule]: NO_SOURCE_RULE_TAG,
};

/**
 * The badge for a Professions row (`confidence` + optional `basis`). A confirmed
 * row was checked against Forever and carries no badge; an unconfirmed one is
 * Classic data when it rests on Classic, else Unconfirmed (beta reports too).
 */
export function confidenceProvenance(confidence: Confidence, basis?: ConfidenceBasis): ProvenanceTag | null {
  if (confidence === "confirmed") return null;
  if (!basis) return { provenance: PROVENANCE.unconfirmed };
  return BASIS_TAG[basis];
}
