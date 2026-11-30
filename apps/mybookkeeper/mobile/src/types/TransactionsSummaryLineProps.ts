export interface TransactionsSummaryLineProps {
  /** How many transactions match, or undefined before the first page arrives. */
  total: number | undefined;
  /** The filters in force, as one line; empty when none. */
  summary: string;
  onClear: () => void;
}
