/** Who to tell when saved values change: a `useSyncExternalStore` subscription and its trigger. */
export interface StoredListeners {
  subscribe: (listener: () => void) => () => void;
  notify: () => void;
}
