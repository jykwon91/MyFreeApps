import { useState } from "react";

/**
 * The active card index for round mode and the keyboard shortcuts, reset to 0
 * whenever `resetKey` changes. The reset happens during render (React's
 * "adjust state when a prop changes" pattern), so no render shows a stale
 * index and no effect has to set state.
 */
export function useActiveCardIndex(resetKey: string): [number, (index: number) => void] {
  const [index, setIndex] = useState(0);
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (lastResetKey !== resetKey) {
    setLastResetKey(resetKey);
    setIndex(0);
  }
  return [index, setIndex];
}
