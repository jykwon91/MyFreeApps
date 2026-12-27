/** The holdings shown, added up. Gain/loss covers only holdings with a cost basis. */
export interface HoldingTotals {
  /** The sum of the known values; 0 when nothing is priced, which is not a value (see `known_value_cents`). */
  value_cents: number;
  /** The same sum, or null when there are holdings and none has a value. */
  known_value_cents: number | null;
  /** How many holdings have no value and so are left out of the sum. */
  unpriced_count: number;
  cost_basis_cents: number | null;
  gain_loss_cents: number | null;
  gain_loss_percent: number | null;
}
