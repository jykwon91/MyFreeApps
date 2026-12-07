import type { StoredValue } from "../../types/platform/storedValue";
import { readStored, readStoredText, removeStored, writeStored } from "./deviceStorage";

interface Snapshot<T> {
  /** The stored string this value was read from (or couldn't replace). */
  raw: string | null;
  value: T;
}

/**
 * The snapshot behind a `useSyncExternalStore` over one saved value. It is cached by the stored string,
 * so it stays the same object until storage changes; `unsaved` keeps a change storage refused to save.
 */
export function createStoredValue<T>(key: string, parse: (raw: unknown) => T | null, fallback: T): StoredValue<T> {
  let cached: Snapshot<T> | null = null;
  let unsaved: Snapshot<T> | null = null;

  return {
    read() {
      const raw = readStoredText(key);
      if (unsaved && unsaved.raw === raw) return unsaved.value;
      unsaved = null;
      if (!cached || cached.raw !== raw) cached = { raw, value: readStored(key, parse, fallback) };
      return cached.value;
    },
    remove() {
      removeStored(key);
      unsaved = null;
      cached = { raw: readStoredText(key), value: fallback };
    },
    write(next) {
      writeStored(key, next);
      const raw = readStoredText(key);
      // Keep `next` itself as the snapshot (not a re-parse of storage), so callers
      // that compare what they just set by identity (the World Map's position) see it.
      if (raw === JSON.stringify(next)) {
        cached = { raw, value: next };
        unsaved = null;
      } else {
        unsaved = { raw, value: next };
      }
    },
  };
}
