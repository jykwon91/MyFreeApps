import { useCountRentOverpaymentTowardLaterRentMutation, useKeepRentOverpaymentMutation } from "@mybookkeeper/api-client/store/rentLedgerApi";
import type { RentPayment } from "@mybookkeeper/api-client/types/rent/rent-payment";
import { keepsAnOverpayment } from "@mybookkeeper/api-client/utils/rentOverpayment";
import { formatCurrency } from "@platform/core/utils/currency";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { LoadingButton, useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import { chargeActionLabel, paymentOn, RENT_MANAGE_MESSAGES } from "../../constants/rentManage";
import { spokenDate } from "../transactions/transactionDisplay";
import { rentWriteFailure } from "./rentWriteFailure";

/**
 * Whether a payment's extra rolls into later rent or stays on the period it landed on. Offered only where
 * the choice changes the ledger: a payment that fits inside its first charge has no extra to keep.
 */
export default function RentOverpaymentAction({ applicantId, rent }: { applicantId: string; rent: RentPayment }) {
  const { showToast } = useToast();
  const [keep] = useKeepRentOverpaymentMutation();
  const [countToward] = useCountRentOverpaymentTowardLaterRentMutation();
  const [isSaving, setIsSaving] = useState(false);
  const isWorking = useRef(false);
  const isKept = keepsAnOverpayment(rent);
  const label = isKept ? RENT_MANAGE_MESSAGES.countTowardLaterRent : RENT_MANAGE_MESSAGES.keepOverpayment;

  if (!isKept && !rent.can_keep_overpayment) return null;

  async function save(): Promise<void> {
    if (isWorking.current) return;
    isWorking.current = true;
    setIsSaving(true);
    const args = { transactionId: rent.transaction_id, applicantId };
    try {
      if (isKept) await countToward(args).unwrap();
      else await keep(args).unwrap();
      showToast(isKept ? RENT_MANAGE_MESSAGES.overpaymentCounted : RENT_MANAGE_MESSAGES.overpaymentKept);
    } catch (error) {
      if (isCancelledRequest(error)) return;
      showToast(rentWriteFailure(error, "other"), "error");
    } finally {
      isWorking.current = false;
      setIsSaving(false);
    }
  }

  return (
    <LoadingButton
      accessibilityLabel={chargeActionLabel(label, paymentOn(formatCurrency(rent.amount), spokenDate(rent.paid_on)))}
      isLoading={isSaving}
      loadingText={RENT_MANAGE_MESSAGES.saving}
      onPress={() => void save()}
      variant="secondary"
    >
      {label}
    </LoadingButton>
  );
}
