import { useCountRentOverpaymentTowardLaterRentMutation, useKeepRentOverpaymentMutation } from "@mybookkeeper/api-client/store/rentLedgerApi";
import type { RentPayment } from "@mybookkeeper/api-client/types/rent/rent-payment";
import { canKeepOverpayment, keptOverpaymentState } from "@mybookkeeper/api-client/utils/rentOverpayment";
import { formatCurrency } from "@platform/core/utils/currency";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { LoadingButton, useTheme, useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import { View } from "react-native";
import { chargeActionLabel, keepOverpayment, keepOverpaymentAgain, paymentOn, RENT_MANAGE_MESSAGES } from "../../constants/rentManage";
import { spokenDate } from "../transactions/transactionDisplay";
import { rentWriteFailure } from "./rentWriteFailure";

type Saving = "keep" | "count" | null;

/**
 * Whether a payment's extra rolls into later rent or stays on the period it landed on. Keeping is offered
 * only where the ledger has an amount to offer; a stored choice can always be undone, whatever it keeps now.
 */
export default function RentOverpaymentAction({ applicantId, rent }: { applicantId: string; rent: RentPayment }) {
  const { spacing } = useTheme();
  const { showToast } = useToast();
  const [keep] = useKeepRentOverpaymentMutation();
  const [countToward] = useCountRentOverpaymentTowardLaterRentMutation();
  const [saving, setSaving] = useState<Saving>(null);
  const isWorking = useRef(false);
  const state = keptOverpaymentState(rent);
  const offered = canKeepOverpayment(rent);

  if (state === "none" && !offered) return null;

  const offer = formatCurrency(rent.keepable_overpayment);
  const keepLabel = state === "outdated" ? keepOverpaymentAgain(offer) : keepOverpayment(offer);
  const payment = paymentOn(formatCurrency(rent.amount), spokenDate(rent.paid_on));

  async function save(action: Exclude<Saving, null>): Promise<void> {
    if (isWorking.current) return;
    isWorking.current = true;
    setSaving(action);
    try {
      if (action === "keep") {
        await keep({ transactionId: rent.transaction_id, applicantId, keptAmount: rent.keepable_overpayment }).unwrap();
        showToast(RENT_MANAGE_MESSAGES.overpaymentKept);
      } else {
        await countToward({ transactionId: rent.transaction_id, applicantId }).unwrap();
        showToast(RENT_MANAGE_MESSAGES.overpaymentCounted);
      }
    } catch (error) {
      if (isCancelledRequest(error)) return;
      showToast(rentWriteFailure(error, "overpayment"), "error");
    } finally {
      isWorking.current = false;
      setSaving(null);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {offered ? (
        <LoadingButton
          accessibilityLabel={chargeActionLabel(keepLabel, payment)}
          disabled={saving === "count"}
          isLoading={saving === "keep"}
          loadingText={RENT_MANAGE_MESSAGES.saving}
          onPress={() => void save("keep")}
          variant="secondary"
        >
          {keepLabel}
        </LoadingButton>
      ) : null}
      {state === "none" ? null : (
        <LoadingButton
          accessibilityLabel={chargeActionLabel(RENT_MANAGE_MESSAGES.countTowardLaterRent, payment)}
          disabled={saving === "keep"}
          isLoading={saving === "count"}
          loadingText={RENT_MANAGE_MESSAGES.saving}
          onPress={() => void save("count")}
          variant="secondary"
        >
          {RENT_MANAGE_MESSAGES.countTowardLaterRent}
        </LoadingButton>
      )}
    </View>
  );
}
