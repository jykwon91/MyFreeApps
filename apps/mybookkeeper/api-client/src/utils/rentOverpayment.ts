import type { RentPayment } from "../types/rent/rent-payment";

const HALF_A_CENT = 0.005;

/**
 * Whether the landlord's choice to keep this payment's extra is leaving money
 * on a charge right now. A kept payment edited down to fit its charge keeps
 * nothing, and showing it as an overpayment (or offering to undo one) would
 * describe money that isn't there.
 */
export function keepsAnOverpayment(payment: RentPayment): boolean {
  return payment.keeps_overpayment && Number(payment.overpaid) >= HALF_A_CENT;
}

/** Whether a charge, or the ledger as a whole, holds a kept overpayment. */
export function hasOverpayment(amount: string): boolean {
  return Number(amount) >= HALF_A_CENT;
}
