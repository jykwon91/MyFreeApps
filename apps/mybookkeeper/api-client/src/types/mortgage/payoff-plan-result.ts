export interface PayoffPlanResult {
  /** Payments left on each loan, in the order the loans were given. */
  months: number[];
  totalInterestCents: number;
}
