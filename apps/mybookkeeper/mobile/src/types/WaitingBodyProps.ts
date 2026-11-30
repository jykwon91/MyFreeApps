export interface WaitingBodyProps {
  isLoading: boolean;
  /** Derived by WaitingCard from the same counts below: every one is zero and no Gmail reauth is needed. */
  isCaughtUp: boolean;
  transactionCount: number | undefined;
  documentCount: number | undefined;
  receiptCount: number | undefined;
  paymentCount: number | undefined;
  duplicateCount: number;
  needsReauth: boolean;
  failedMessage: string | null;
  onRetry: () => Promise<void>;
}
