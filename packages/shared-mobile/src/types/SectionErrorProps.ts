import type { PressHandler } from "./PressHandler";

export interface SectionErrorProps {
  message: string;
  retryLabel: string;
  /** Shown on the button while the retry is in flight. */
  retryingLabel?: string;
  onRetry: PressHandler;
  /** For a retry that returns no promise: shows the button busy while the caller says it is in flight. */
  isRetrying?: boolean;
}
