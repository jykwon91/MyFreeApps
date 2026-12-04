import type { RentPayment } from "@mybookkeeper/api-client/types/rent/rent-payment";
import { keepsAnOverpayment } from "@mybookkeeper/api-client/utils/rentOverpayment";
import { formatCurrency } from "@/shared/utils/currency";

/** What a payment did, in rent terms. Silence when it isn't rent: a deposit
 *  is held, not earned, and labelling it would be wrong. */
export function rentPaymentLabel(rent: RentPayment | undefined): string | null {
  if (!rent) return null;
  if (rent.applied_to.length === 0) return "Held as credit";
  const applied = `Applied to ${rent.applied_to.join(" and ")}`;
  if (!keepsAnOverpayment(rent)) return applied;
  return `${applied} · ${formatCurrency(rent.overpaid)} kept as overpayment`;
}
