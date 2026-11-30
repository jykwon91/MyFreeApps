import { PROPERTY_SPLIT_LABELS as L } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import { useRemovePropertySplitMutation, useSetPropertySplitMutation } from "@mybookkeeper/api-client/store/transactionsApi";
import type { TransactionPropertySplitRequest } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplitRequest";
import { useToast } from "@platform/mobile";
import { useRef } from "react";
import { PROPERTY_SPLIT_MESSAGES, REMOVE_SPLIT_FAILURE, SAVE_SPLIT_FAILURE } from "../../constants/propertySplit";
import { askOnce } from "../../lib/askOnce";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import type { PropertySplitActions } from "../../types/PropertySplitActions";

/** Saves, changes or removes one transaction's property split, with a toast for how it went. */
export function useTransactionPropertySplit(transactionId: string): PropertySplitActions {
  const { showToast } = useToast();
  const [setSplit] = useSetPropertySplitMutation();
  const [removeSplit] = useRemovePropertySplitMutation();
  const saveWrite = useWrite();
  const removeWrite = useWrite();
  const asking = useRef(false);

  async function save(request: TransactionPropertySplitRequest): Promise<boolean> {
    let ways = 0;
    return runWrite(
      saveWrite,
      showToast,
      SAVE_SPLIT_FAILURE,
      async () => {
        ways = (await setSplit({ id: transactionId, data: request }).unwrap()).property_splits.length;
      },
      { success: () => L.saved(ways), showServerReason: true },
    );
  }

  async function remove(): Promise<void> {
    await runWrite(removeWrite, showToast, REMOVE_SPLIT_FAILURE, () => removeSplit(transactionId).unwrap(), { success: () => L.removed });
  }

  function askToRemove(): void {
    if (removeWrite.isBusy) return;
    askOnce(asking, PROPERTY_SPLIT_MESSAGES.confirmRemoveTitle, L.removeHelp, {
      text: PROPERTY_SPLIT_MESSAGES.confirmRemoveAction,
      style: "destructive",
      onPress: () => void remove(),
    });
  }

  return { save, askToRemove, isSaving: saveWrite.isBusy, isRemoving: removeWrite.isBusy };
}
