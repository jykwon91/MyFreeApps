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
  /** A choice to keep this payment's extra is stored, whether or not it
   *  applies right now, so it can always be seen and undone. */
  keeps_overpayment: boolean;
  /** The amount that choice sets aside now; "0.00" when it does not apply. */
  overpaid: string;
  /** The payment's amount changed since the choice, so the kept amount is
   *  not applied until the landlord chooses again. */
  keep_choice_outdated: boolean;
  /** What keeping this payment's extra would set aside, as offered now;
   *  "0.00" when nothing is offered. */
  keepable_overpayment: string;
}
