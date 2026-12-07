/** One saved list of ticked ids, shared by every screen that shows it. Each change returns the way to take it back. */
export interface IdSetStore<T extends string | number> {
  /** The same set until something changes: what a `useSyncExternalStore` needs. */
  read: () => ReadonlySet<T>;
  subscribe: (listener: () => void) => () => void;
  /** Ticks (or unticks) `ids`. What it returns puts back only the ids this call changed. */
  set: (ids: readonly T[], value: boolean) => () => void;
  /** Flips one id. */
  toggle: (id: T) => () => void;
  /** Empties the list, ids the data no longer has included. What it returns puts back what was there. */
  clear: () => () => void;
}
