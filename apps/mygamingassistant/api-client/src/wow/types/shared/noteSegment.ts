import type { PlainProvenance } from "../provenance/plainProvenance";

/** A piece of a "Where this comes from" paragraph: words, or a provenance tag between them. */
export type NoteSegment = string | { provenance: PlainProvenance };
