/** What one payoff schedule is computed from. */
export interface PayoffTerms {
  balanceCents: number;
  /** Annual rate in percent: ``7.125``. */
  ratePct: number;
  /** Principal and interest, without escrow. */
  monthlyPaymentCents: number;
  extraMonthlyCents: number;
  /** Paid once, with the next payment. */
  lumpSumCents: number;
}
