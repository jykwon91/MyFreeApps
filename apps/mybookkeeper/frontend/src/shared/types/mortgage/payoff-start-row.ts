import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";

/** One "Which first" row, ready to show. */
export interface PayoffStartRow {
  mortgage: Mortgage;
  /** The rate to show beside the outcome. */
  rate: string | null;
  outcome: string;
  debtFree: string | null;
  isBest: boolean;
}
