import { PERSONAL_TRANSFER_LABELS as L } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import { LoadingButton, SwitchRow, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { PERSONAL_TRANSFER_PHONE_MESSAGES, TRANSACTION_PERSONAL_TRANSFER_COPY } from "../../constants/personalTransfer";
import type { TransactionSectionProps } from "../../types/TransactionSectionProps";
import TransactionFact from "./TransactionFact";
import { usePersonalTransferActions } from "./usePersonalTransferActions";

/** On a transaction: mark it a personal transfer, or take that back. Writers only, and never a duplicate, which is merged or deleted instead. */
export default function TransactionPersonalTransferSection({ transaction, canWrite }: TransactionSectionProps) {
  const { colors, fontSize } = useTheme();
  const actions = usePersonalTransferActions(transaction.id, TRANSACTION_PERSONAL_TRANSFER_COPY);
  const [forgetSender, setForgetSender] = useState(true);

  if (!canWrite || transaction.status === "duplicate") return null;

  if (transaction.status !== "personal_transfer") {
    return (
      <>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{L.markHelp}</Text>
        <LoadingButton disabled={actions.isBusy} isLoading={actions.isMarking} loadingText={L.markOnCardPending} onPress={() => void actions.mark()} variant="secondary">
          {L.markOnTransaction}
        </LoadingButton>
      </>
    );
  }

  const payer = transaction.payer_name;
  return (
    <>
      <TransactionFact label={PERSONAL_TRANSFER_PHONE_MESSAGES.factLabel} value={L.marked} />
      {payer ? <SwitchRow disabled={actions.isBusy} label={L.forgetSenderToggle(payer)} onValueChange={setForgetSender} value={forgetSender} /> : null}
      <LoadingButton
        disabled={actions.isBusy}
        isLoading={actions.isUnmarking}
        loadingText={L.unmarkPending}
        onPress={() => void actions.unmark(Boolean(payer) && forgetSender)}
        variant="secondary"
      >
        {L.unmark}
      </LoadingButton>
    </>
  );
}
