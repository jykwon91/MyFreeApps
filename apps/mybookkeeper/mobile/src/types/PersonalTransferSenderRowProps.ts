import type { PersonalTransferSender } from "@mybookkeeper/api-client/types/personal-transfer/personal-transfer-sender";

export interface PersonalTransferSenderRowProps {
  sender: PersonalTransferSender;
  canWrite: boolean;
  isForgetting: boolean;
  /** True while any sender is being forgotten, so only one goes at a time. */
  isBusy: boolean;
  onForget: (sender: PersonalTransferSender) => void;
}
