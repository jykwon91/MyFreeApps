import type { PayoffSchedule } from "./payoff-schedule";

/** The loan paid as agreed against the same loan with the extra money. */
export interface PayoffComparison {
  without: PayoffSchedule;
  with: PayoffSchedule;
  interestSavedCents: number;
  monthsSooner: number;
  /** The lump sum covers the whole balance. */
  paysOffNow: boolean;
}
