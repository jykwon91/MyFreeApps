import { formatCurrency } from "@/shared/utils/currency";
import { hasOverpayment } from "@mybookkeeper/api-client/utils/rentOverpayment";

export interface RentTotalsLineProps {
  totalCharged: string;
  totalPaid: string;
  keptOverpayment: string;
}

/**
 * The two lifetime totals the balance is the difference of.
 *
 * Shown beside the balance so "owes $422.58" can be checked against the
 * numbers it came from rather than taken on faith. A kept overpayment is
 * received but counts toward nothing, so it is named; otherwise the paid and
 * charged figures would not add up to the balance.
 */
export default function RentTotalsLine({
  totalCharged,
  totalPaid,
  keptOverpayment,
}: RentTotalsLineProps) {
  return (
    <span
      className="text-xs text-muted-foreground tabular-nums"
      data-testid="rent-totals-line"
    >
      {formatCurrency(totalPaid)} paid
      {hasOverpayment(keptOverpayment)
        ? ` (${formatCurrency(keptOverpayment)} kept as overpayment)`
        : ""}{" "}
      of {formatCurrency(totalCharged)} charged
    </span>
  );
}
