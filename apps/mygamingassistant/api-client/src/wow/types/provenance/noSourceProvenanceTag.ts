import type { NoSourceEvidence } from "./noSourceEvidence";

/** A "No Forever source" badge: its detail is the checked-tables evidence, which only `noSourceTags.ts` can write. */
export interface NoSourceProvenanceTag {
  readonly provenance: "noSource";
  readonly detail: NoSourceEvidence;
  readonly date?: string;
}
