/** A question waiting for the human check's token. */
export interface AskTurnstileWaiter {
  resolve: (token: string) => void;
  reject: (error: Error) => void;
}
