import { LoadingButton, showError, showSuccess } from "@platform/ui";
import {
  useCountRentOverpaymentTowardLaterRentMutation,
  useKeepRentOverpaymentMutation,
} from "@mybookkeeper/api-client/store/rentLedgerApi";
import type { RentPayment } from "@mybookkeeper/api-client/types/rent/rent-payment";
import { keepsAnOverpayment } from "@mybookkeeper/api-client/utils/rentOverpayment";

export interface RentOverpaymentActionProps {
  rent: RentPayment;
  applicantId: string;
}

/**
 * Whether a payment's extra rolls into later rent or stays on the period it
 * landed on. Offered only where the choice changes the ledger: a payment that
 * fits inside its first charge has no extra to keep.
 */
export default function RentOverpaymentAction({
  rent,
  applicantId,
}: RentOverpaymentActionProps) {
  const [keep, { isLoading: isKeeping }] = useKeepRentOverpaymentMutation();
  const [countToward, { isLoading: isCounting }] =
    useCountRentOverpaymentTowardLaterRentMutation();
  const args = { transactionId: rent.transaction_id, applicantId };

  if (keepsAnOverpayment(rent)) {
    return (
      <LoadingButton
        type="button"
        variant="secondary"
        size="sm"
        isLoading={isCounting}
        loadingText="Saving..."
        data-testid="rent-count-overpayment-button"
        onClick={() => {
          void countToward(args)
            .unwrap()
            .then(() => showSuccess("The extra now counts toward later rent."))
            .catch(() => showError("Couldn't change that payment. Please try again."));
        }}
      >
        Count it toward later rent
      </LoadingButton>
    );
  }

  if (!rent.can_keep_overpayment) return null;

  return (
    <LoadingButton
      type="button"
      variant="secondary"
      size="sm"
      isLoading={isKeeping}
      loadingText="Saving..."
      data-testid="rent-keep-overpayment-button"
      onClick={() => {
        void keep(args)
          .unwrap()
          .then(() =>
            showSuccess("Kept the extra as an overpayment. Later rent stays owed in full."),
          )
          .catch(() => showError("Couldn't change that payment. Please try again."));
      }}
    >
      Keep extra as overpayment
    </LoadingButton>
  );
}
