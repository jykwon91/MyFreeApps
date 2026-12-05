import type { ProvenanceTag } from "../provenance/provenanceTag";

/** One sentence of how the numbers are worked out, with where that part comes from. */
export interface DownrankFormulaPoint {
  key: "share" | "lowLevel" | "pastMax" | "perSecond";
  text: string;
  tags: readonly ProvenanceTag[];
}
