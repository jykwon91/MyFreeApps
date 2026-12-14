import { PROVENANCE_DETAIL } from "./provenanceLabels";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

/** A quest fact with no Forever source (Classic data): who gives it, its quest line, who takes it back. */
export const NO_SOURCE_QUEST_TAG: ProvenanceTag = { provenance: PROVENANCE.noSource };

/** A Classic route, spot or location: zones to go to, trainer and spawn spots. */
export const NO_SOURCE_ROUTE_TAG: ProvenanceTag = { provenance: PROVENANCE.noSource, detail: PROVENANCE_DETAIL.classicRoute };

/** A Classic game rule: skill-up colours, the skinning level rule. */
export const NO_SOURCE_RULE_TAG: ProvenanceTag = { provenance: PROVENANCE.noSource, detail: PROVENANCE_DETAIL.classicRule };

/** Who teaches a profession rank: every Classic trainer for your faction. */
export const NO_SOURCE_TRAINERS_TAG: ProvenanceTag = { provenance: PROVENANCE.noSource, detail: PROVENANCE_DETAIL.classicTrainers };
