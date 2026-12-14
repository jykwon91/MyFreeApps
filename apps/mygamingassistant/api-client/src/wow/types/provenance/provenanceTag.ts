import type { NoSourceProvenanceTag } from "./noSourceProvenanceTag";
import type { PlainProvenanceTag } from "./plainProvenanceTag";

/** A fact's provenance badge: its kind, plus optional extras for the badge's explanation. */
export type ProvenanceTag = PlainProvenanceTag | NoSourceProvenanceTag;
