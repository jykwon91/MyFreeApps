/** What Hermes's `enablePromiseRejectionTracker` takes: React Native's own options have this shape. */
export interface PromiseRejectionTrackerOptions {
  allRejections: boolean;
  onUnhandled: (id: number, rejection: unknown) => void;
  onHandled: (id: number) => void;
}
