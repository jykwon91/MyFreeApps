import { errorDetail } from "./errorDetail";
import type { KeptOverpaymentState } from "../types/rent/kept-overpayment-state";
import type { RentPayment } from "../types/rent/rent-payment";

const HALF_A_CENT = 0.005;

/** Whether a charge, a payment or the ledger as a whole holds a kept overpayment. */
export function hasOverpayment(amount: string): boolean {
  return Number(amount) >= HALF_A_CENT;
}

/** Whether the ledger offers to keep this payment's extra. */
export function canKeepOverpayment(payment: RentPayment): boolean {
  return hasOverpayment(payment.keepable_overpayment);
}

/** A stored choice is always shown with a way to undo it, whatever it keeps. */
export function keptOverpaymentState(payment: RentPayment): KeptOverpaymentState {
  if (!payment.keeps_overpayment) return "none";
  return payment.keep_choice_outdated ? "outdated" : "applied";
}

const KEEP_FAILED = "Couldn't change that payment. Please try again.";

/**
 * The message for a failed keep or undo. A 409 says why in words meant for
 * the host (nothing to keep, or the offered amount changed); anything else
 * gets the generic retry message.
 */
export function overpaymentFailureMessage(error: unknown): string {
  const status = (error as { status?: unknown } | null)?.status;
  const detail = errorDetail(error);
  return status === 409 && typeof detail === "string" ? detail : KEEP_FAILED;
}
