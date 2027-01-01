export interface PayoffSchedule {
  /** Payments left, counting the next one. */
  months: number;
  totalInterestCents: number;
}
