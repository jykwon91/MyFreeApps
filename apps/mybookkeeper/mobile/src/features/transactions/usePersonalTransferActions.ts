import {
  useMarkPersonalTransferMutation,
  useUnmarkPersonalTransferMutation,
} from "@mybookkeeper/api-client/store/personalTransferApi";
import { personalTransferMarkedMessage, personalTransferUnmarkedMessage } from "@mybookkeeper/api-client/utils/personalTransferMessages";
import { useToast } from "@platform/mobile";
import { PERSONAL_TRANSFER_MARK_FAILURE, PERSONAL_TRANSFER_PHONE_MESSAGES as MESSAGES, PERSONAL_TRANSFER_UNMARK_FAILURE } from "../../constants/personalTransfer";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import type { PersonalTransferActions } from "../../types/PersonalTransferActions";

/** Marks one transaction a personal transfer, or takes that back, and says how it went. */
export function usePersonalTransferActions(transactionId: string): PersonalTransferActions {
  const { showToast } = useToast();
  const [markMutation] = useMarkPersonalTransferMutation();
  const [unmarkMutation] = useUnmarkPersonalTransferMutation();
  const markWrite = useWrite();
  const unmarkWrite = useWrite();
  const isBusy = markWrite.isBusy || unmarkWrite.isBusy;

  async function unmark(forgetSender: boolean): Promise<boolean> {
    if (isBusy) return false;
    return runWrite(
      unmarkWrite,
      showToast,
      PERSONAL_TRANSFER_UNMARK_FAILURE,
      async () => {
        const result = await unmarkMutation({ transaction_id: transactionId, forget_sender: forgetSender }).unwrap();
        showToast(personalTransferUnmarkedMessage(result));
      },
      { showServerReason: true },
    );
  }

  async function mark(): Promise<boolean> {
    if (isBusy) return false;
    return runWrite(
      markWrite,
      showToast,
      PERSONAL_TRANSFER_MARK_FAILURE,
      async () => {
        const result = await markMutation(transactionId).unwrap();
        // Undo takes back the whole tap, the remembered sender included.
        showToast(personalTransferMarkedMessage(result), "success", {
          label: MESSAGES.undo,
          accessibilityHint: MESSAGES.undoHint,
          onPress: () => void unmark(true),
        });
      },
      { showServerReason: true },
    );
  }

  return { mark, unmark, isMarking: markWrite.isBusy, isUnmarking: unmarkWrite.isBusy, isBusy };
}
