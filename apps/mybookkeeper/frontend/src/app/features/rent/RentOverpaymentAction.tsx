import { LoadingButton, showError, showSuccess } from "@platform/ui";
import {
  useCountRentOverpaymentTowardLaterRentMutation,
  useKeepRentOverpaymentMutation,
} from "@mybookkeeper/api-client/store/rentLedgerApi";
import type { RentPayment } from "@mybookkeeper/api-client/types/rent/rent-payment";
import {
  canKeepOverpayment,
  keptOverpaymentState,
  overpaymentFailureMessage,
} from "@mybookkeeper/api-client/utils/rentOverpayment";
import { formatCurrency } from "@/shared/utils/currency";

export interface RentOverpaymentActionProps {
  rent: RentPayment;
  applicantId: string;
}

/**
 * Whether a payment's extra rolls into later rent or stays on the period it
 * landed on. Keeping is offered only where the ledger has an amount to offer;
 * a stored choice can always be undone, whatever it keeps right now.
 */
export default function RentOverpaymentAction({
  rent,
  applicantId,
}: RentOverpaymentActionProps) {
  const [keep, { isLoading: isKeeping }] = useKeepRentOverpaymentMutation();
  const [countToward, { isLoading: isCounting }] =
    useCountRentOverpaymentTowardLaterRentMutation();
  const state = keptOverpaymentState(rent);
  const offered = canKeepOverpayment(rent);
  if (state === "none" && !offered) return null;

  const busy = isKeeping || isCounting;
  const offer = formatCurrency(rent.keepable_overpayment);

  return (
    <div className="flex flex-wrap gap-2">
      {offered ? (
        <LoadingButton
          type="button"
          variant="secondary"
          size="sm"
          isLoading={isKeeping}
          disabled={busy}
          loadingText="Saving..."
          data-testid="rent-keep-overpayment-button"
          onClick={() => {
            void keep({
              transactionId: rent.transaction_id,
              applicantId,
              keptAmount: rent.keepable_overpayment,
            })
              .unwrap()
              .then(() =>
                showSuccess("Kept the extra as an overpayment. Later rent stays owed in full."),
              )
              .catch((error: unknown) => showError(overpaymentFailureMessage(error)));
          }}
        >
          {state === "outdated" ? `Keep ${offer} again` : `Keep ${offer} as overpayment`}
        </LoadingButton>
      ) : null}
      {state !== "none" ? (
        <LoadingButton
          type="button"
          variant="secondary"
          size="sm"
          isLoading={isCounting}
          disabled={busy}
          loadingText="Saving..."
          data-testid="rent-count-overpayment-button"
          onClick={() => {
            void countToward({ transactionId: rent.transaction_id, applicantId })
              .unwrap()
              .then(() => showSuccess("The extra now counts toward later rent."))
              .catch((error: unknown) => showError(overpaymentFailureMessage(error)));
          }}
        >
          Count it toward later rent
        </LoadingButton>
      ) : null}
    </div>
  );
}
