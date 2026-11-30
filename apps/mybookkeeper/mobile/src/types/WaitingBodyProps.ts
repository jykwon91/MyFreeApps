export interface WaitingBodyProps {
  isLoading: boolean;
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
