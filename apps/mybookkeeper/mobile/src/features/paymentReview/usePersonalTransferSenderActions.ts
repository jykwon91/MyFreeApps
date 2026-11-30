import { PERSONAL_TRANSFER_LABELS as L } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import { useForgetPersonalTransferSenderMutation } from "@mybookkeeper/api-client/store/personalTransferApi";
import type { PersonalTransferSender } from "@mybookkeeper/api-client/types/personal-transfer/personal-transfer-sender";
import { personalSenderForgottenMessage } from "@mybookkeeper/api-client/utils/personalTransferMessages";
import { useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import { FORGET_SENDER_FAILURE } from "../../constants/personalTransferSenders";
import { askOnce } from "../../lib/askOnce";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";

/** Forgetting a remembered sender: asks first, then tells how it went in a toast. */
export function usePersonalTransferSenderActions(refetchSenders: () => unknown) {
  const { showToast } = useToast();
  const write = useWrite();
  const [forget] = useForgetPersonalTransferSenderMutation();
  const [forgettingId, setForgettingId] = useState<string | null>(null);
  const asking = useRef(false);
  // useWrite only locks the write itself; this also covers the moment before it starts, and tells the row which sender is going.
  const isForgetting = useRef(false);

  async function forgetNow(sender: PersonalTransferSender): Promise<void> {
    if (isForgetting.current) return;
    isForgetting.current = true;
    setForgettingId(sender.id);
    try {
      const didForget = await runWrite(write, showToast, FORGET_SENDER_FAILURE, () => forget(sender.id).unwrap(), {
        success: () => personalSenderForgottenMessage(sender),
      });
      // A refused forget (already gone, say) leaves a stale row, so reload the list to show what's really there.
      if (!didForget) await refetchSenders();
    } finally {
      isForgetting.current = false;
      setForgettingId(null);
    }
  }

  /** A wrong tap would send that sender's next payments back to the queue. */
  function askToForget(sender: PersonalTransferSender): void {
    askOnce(asking, L.forgetConfirmTitle(sender.display_name), L.forgetConfirmBody(sender.display_name), {
      text: L.forget,
      style: "destructive",
      onPress: () => void forgetNow(sender),
    });
  }

  return { forgettingId, askToForget };
}
