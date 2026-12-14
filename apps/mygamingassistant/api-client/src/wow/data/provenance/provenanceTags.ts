import { PROVENANCE_DETAIL } from "./provenanceLabels";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { PlainProvenanceTag } from "../../types/provenance/plainProvenanceTag";

/** Classic data with nothing more to say: the plain tag. */
export const CLASSIC_TAG: PlainProvenanceTag = { provenance: PROVENANCE.classic };

/** A Classic quest fact: who gives it, its quest line, who takes it back. */
export const CLASSIC_QUEST_TAG: PlainProvenanceTag = CLASSIC_TAG;

/** A Classic route, spot or location: zones to go to, trainer and spawn spots. */
export const CLASSIC_ROUTE_TAG: PlainProvenanceTag = { provenance: PROVENANCE.classic, detail: PROVENANCE_DETAIL.classicRoute };

/** A Classic game rule: skill-up colours, the skinning level rule. */
export const CLASSIC_RULE_TAG: PlainProvenanceTag = { provenance: PROVENANCE.classic, detail: PROVENANCE_DETAIL.classicRule };
