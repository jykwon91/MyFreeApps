import type { Provenance } from "./provenance";

/** Every provenance but `noSource`, which a badge may only show with the checked-tables evidence (`NoSourceProvenanceTag`). */
export type PlainProvenance = Exclude<Provenance, "noSource">;
