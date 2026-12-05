import type { StoredListeners } from "../../types/platform/storedListeners";
import { onStoredElsewhere } from "./deviceStorage";

/** The listeners of one store over `keys`, also told when another tab changes one of them. */
export function createStoredListeners(keys: readonly string[]): StoredListeners {
  const listeners = new Set<() => void>();
  let stopWatching: (() => void) | null = null;

  function notify(): void {
    listeners.forEach((listener) => listener());
  }

  return {
    notify,
    subscribe(listener) {
      stopWatching ??= onStoredElsewhere(keys, notify);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        stopWatching?.();
        stopWatching = null;
      };
    },
  };
}
