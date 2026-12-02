/**
 * Platform-wide cost-transparency figures for the current month.
 * Served by the shared, public `GET /transparency` endpoint.
 * Amounts are in cents to avoid float rounding — divide by 100 for display.
 */
export interface TransparencyData {
  /** Display label for the period, e.g. "June 2026". */
  month: string;
  /** Total platform server costs for the month, in cents. */
  costs_cents: number;
  /** Donations received for the month, in cents (net of processor fees). */
  donations_cents: number;
  /** ISO timestamp of the last automated sync, or null if never synced. */
  updated_at: string | null;
  /** False until the operator has configured monthly costs — the widget hides itself. */
  configured: boolean;
}
