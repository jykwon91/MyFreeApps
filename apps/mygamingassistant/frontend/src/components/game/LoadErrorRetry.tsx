import { useState } from "react";
import { AlertBox, LoadingButton } from "@platform/ui";

interface LoadErrorRetryProps {
  /** What didn't load, e.g. "Couldn't load games." */
  message: string;
  /** Return the promise when the retry's end is known: the button then shows its own busy state from the press. */
  onRetry: () => unknown;
  /** True while the retry is in flight, for a retry that returns no promise. */
  retrying?: boolean;
}

/**
 * A failed page load with a way out. "Please refresh the page" is a dead end
 * inside the Discord Activity — Discord's frame has no refresh button — so the
 * request is retried in place, and the button shows it's working.
 */
export default function LoadErrorRetry({ message, onRetry, retrying = false }: LoadErrorRetryProps) {
  const [pressed, setPressed] = useState(false);
  async function retry() {
    setPressed(true);
    try {
      await onRetry();
    } finally {
      setPressed(false);
    }
  }
  return (
    <AlertBox variant="error">
      <div className="flex flex-wrap items-center gap-3">
        <span>{message}</span>
        <LoadingButton size="sm" variant="secondary" isLoading={retrying || pressed} loadingText="Retrying…" onClick={() => void retry()}>
          Try again
        </LoadingButton>
      </div>
    </AlertBox>
  );
}
