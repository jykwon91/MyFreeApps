import {
  useMarkPersonalTransferMutation,
  useUnmarkPersonalTransferMutation,
} from "@mybookkeeper/api-client/store/personalTransferApi";
import { personalTransferMarkedMessage, personalTransferUnmarkedMessage } from "@mybookkeeper/api-client/utils/personalTransferMessages";
import { useToast } from "@platform/mobile";
import { PERSONAL_TRANSFER_PHONE_MESSAGES as MESSAGES } from "../../constants/personalTransfer";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import type { PersonalTransferActions } from "../../types/PersonalTransferActions";
import type { PersonalTransferCopy } from "../../types/PersonalTransferCopy";

/** Marks one transaction a personal transfer (with an Undo on the toast), or takes that back, and says how it went. Shared by the transaction and Payment Review. */
export function usePersonalTransferActions(transactionId: string, copy: PersonalTransferCopy): PersonalTransferActions {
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
      copy.unmarkFailure,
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
      copy.markFailure,
      async () => {
        const result = await markMutation(transactionId).unwrap();
        // Undo takes back the whole tap, the remembered sender included.
        showToast(personalTransferMarkedMessage(result), "success", {
          label: MESSAGES.undo,
          accessibilityHint: copy.undoHint,
          onPress: () => void unmark(true),
        });
      },
      { showServerReason: true },
    );
  }

  return { mark, unmark, isMarking: markWrite.isBusy, isUnmarking: unmarkWrite.isBusy, isBusy };
}
