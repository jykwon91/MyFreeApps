export interface PersonalTransferActions {
  /** Marks the transaction, then offers an Undo; true once it's marked. */
  mark: () => Promise<boolean>;
  /** Puts it back; `forgetSender` also stops skipping that sender's future payments. */
  unmark: (forgetSender: boolean) => Promise<boolean>;
  isMarking: boolean;
  isUnmarking: boolean;
  /** Either write in flight: nothing else may be sent. */
  isBusy: boolean;
}
