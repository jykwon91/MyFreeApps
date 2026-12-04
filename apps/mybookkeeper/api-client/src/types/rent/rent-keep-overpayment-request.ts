/** Body of a request to keep a rent payment's extra as an overpayment. */
export interface RentKeepOverpaymentRequest {
  /** The host's date for the ledger view the amount was offered in. */
  as_of: string;
  /** The amount the host was offered; refused if the ledger now offers another. */
  kept_amount: string;
}
