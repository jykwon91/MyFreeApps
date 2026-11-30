import { LoadingButton } from "@platform/mobile";
import { TRANSACTION_SELECTION_MESSAGES as SELECTION_MESSAGES } from "../../constants/transactionSelection";
import type { TransactionSelectToggleProps } from "../../types/TransactionSelectToggleProps";

export default function TransactionSelectToggle({ isSelecting, isAllSelected, isSelectingAll, onSelectAll, onStart }: TransactionSelectToggleProps) {
  if (isSelecting) {
    return (
      <LoadingButton
        accessibilityLabel={SELECTION_MESSAGES.selectAllLabel}
        disabled={isAllSelected}
        isLoading={isSelectingAll}
        loadingText={SELECTION_MESSAGES.selectingAll}
        onPress={onSelectAll}
        style={{ flex: 1 }}
        variant="secondary"
      >
        {SELECTION_MESSAGES.selectAll}
      </LoadingButton>
    );
  }
  return (
    <LoadingButton accessibilityLabel="Select several transactions" onPress={onStart} style={{ flex: 1 }} variant="secondary">
      Select
    </LoadingButton>
  );
}
