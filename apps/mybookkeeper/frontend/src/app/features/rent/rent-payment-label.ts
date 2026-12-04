import type { RentPayment } from "@mybookkeeper/api-client/types/rent/rent-payment";
import { keptOverpaymentState } from "@mybookkeeper/api-client/utils/rentOverpayment";
import { formatCurrency } from "@/shared/utils/currency";

/** What a payment did, in rent terms. Silence when it isn't rent: a deposit
 *  is held, not earned, and labelling it would be wrong. */
export function rentPaymentLabel(rent: RentPayment | undefined): string | null {
  if (!rent) return null;
  const applied =
    rent.applied_to.length === 0
      ? "Held as credit"
      : `Applied to ${rent.applied_to.join(" and ")}`;
  const state = keptOverpaymentState(rent);
  if (state === "applied") {
    return `${applied} · ${formatCurrency(rent.overpaid)} kept as overpayment`;
  }
  if (state === "outdated") {
    return `${applied} · Kept overpayment on hold: this payment's amount changed`;
  }
  return applied;
}
