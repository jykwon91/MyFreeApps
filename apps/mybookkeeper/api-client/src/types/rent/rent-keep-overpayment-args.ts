/** Arguments for keeping a rent payment's extra as an overpayment. */
export interface RentKeepOverpaymentArgs {
  transactionId: string;
  applicantId: string;
  /** The amount the ledger offered, from the payment's `keepable_overpayment`. */
  keptAmount: string;
}
