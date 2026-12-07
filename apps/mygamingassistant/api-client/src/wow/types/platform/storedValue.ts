/** One saved value, read back as the same object until what's stored changes. */
export interface StoredValue<T> {
  read: () => T;
  /** Saves `next`; if storage refuses it, `read` still returns it until storage changes. Tells no one. */
  write: (next: T) => void;
  /** Removes what is saved and forgets any unsaved change: `read` gives the fallback until something is written. */
  remove: () => void;
}
