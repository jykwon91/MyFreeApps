import type { PlainProvenance } from "./plainProvenance";

/** A badge for any provenance but `noSource`, which needs evidence (`NoSourceProvenanceTag`). */
export interface PlainProvenanceTag {
  provenance: PlainProvenance;
  /** An extra line under the badge's description, e.g. why an unconfirmed row is listed. */
  detail?: string;
  /** For `seen`: when it was seen, already formatted for display. */
  date?: string;
}
