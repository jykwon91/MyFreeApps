import { useSyncExternalStore } from "react";
import { stringIdStore } from "../lib/checklists/stringIdStores";
import type { Checklist } from "../types/checklists/checklist";

/** The ticked ids saved under `storageKey`, the same on every screen that shows them. */
export function useChecklist(storageKey: string): Checklist {
  const store = stringIdStore(storageKey);
  const checked = useSyncExternalStore(store.subscribe, store.read);
  return { checked, toggle: store.toggle, setMany: store.set, clear: store.clear };
}
