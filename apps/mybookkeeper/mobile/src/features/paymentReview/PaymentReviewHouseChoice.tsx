import { ChoiceGroup, LoadingButton } from "@platform/mobile";
import { useState } from "react";
import { PAYMENT_REVIEW_MESSAGES as MESSAGES } from "../../constants/paymentReview";
import type { TenantChoice } from "../../types/TenantChoice";

interface PaymentReviewHouseChoiceProps {
  houses: readonly TenantChoice[];
  accessibilityLabel: string;
  isBusy: boolean;
  isConfirming: boolean;
  onConfirm: (house: TenantChoice) => void;
}

/** Nothing is preselected: a guess between two houses is what sent this row to the queue. */
export default function PaymentReviewHouseChoice({ houses, accessibilityLabel, isBusy, isConfirming, onConfirm }: PaymentReviewHouseChoiceProps) {
  const [houseId, setHouseId] = useState("");
  const house = houses.find((candidate) => candidate.id === houseId);
  return (
    <>
      <ChoiceGroup
        disabled={isBusy}
        label={MESSAGES.whichHouse}
        onChange={setHouseId}
        options={houses.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
        value={houseId}
      />
      <LoadingButton
        accessibilityHint={house ? undefined : MESSAGES.chooseHouseHint}
        accessibilityLabel={accessibilityLabel}
        disabled={isBusy || !house}
        isLoading={isConfirming}
        loadingText={MESSAGES.saving}
        onPress={() => {
          if (house) onConfirm(house);
        }}
      >
        {MESSAGES.confirmHouse}
      </LoadingButton>
    </>
  );
}
