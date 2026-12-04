/** A rent payment as it appears in the ledger's payment list. */
export interface RentPayment {
  transaction_id: string;
  paid_on: string;
  amount: string;
  payer_name: string | null;
  payment_method: string | null;
  /** Not yet consumed by any charge — the tenant is paid ahead. */
  unapplied: string;
  /** Period labels this payment settled, e.g. ["August 2026"]. */
  applied_to: string[];
  /** The landlord kept this payment's extra on the first charge it lands on. */
  keeps_overpayment: boolean;
  /** What that choice leaves on the charge now; "0.00" when the payment no
   *  longer pays past its first charge. */
  overpaid: string;
  /** Keeping the extra would change the ledger: the payment carries money past
   *  the first charge it lands on and is not already kept. */
  can_keep_overpayment: boolean;
}
