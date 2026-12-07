import type { IdSetStore } from "../../types/checklists/idSetStore";
import { createIdSetStore } from "./createIdSetStore";

const stores = new Map<string, IdSetStore<string>>();

function isString(value: unknown): value is string {
  return typeof value === "string";
}

/** The one store for the string-id list saved under `key`, so every screen showing it sees the same ticks. */
export function stringIdStore(key: string): IdSetStore<string> {
  let store = stores.get(key);
  if (!store) {
    store = createIdSetStore(key, isString);
    stores.set(key, store);
  }
  return store;
}
