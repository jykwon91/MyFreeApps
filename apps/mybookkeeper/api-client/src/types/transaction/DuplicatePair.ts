import type { DuplicateTransaction } from "./DuplicateTransaction";
import type { MergeFieldSide } from "./MergeFieldSide";

export interface DuplicatePair {
  id: string;
  transaction_a: DuplicateTransaction;
  transaction_b: DuplicateTransaction;
  date_diff_days: number;
  property_match: boolean;
  confidence: string;
  /**
   * The row whose property (or split) a merge keeps when nobody picks, decided
   * by the server. Optional for a server that predates it, which reads as "a".
   */
  default_property_side?: MergeFieldSide;
}
