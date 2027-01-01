import { useSyncExternalStore } from "react";
import { BOARD_PREFS_CODE, BOARD_PREFS_FILE, BOARD_PREFS_LABEL } from "../constants/boardPrefs";
import { createFileStorage } from "./wowPlatform/createFileStorage";

const listeners = new Set<() => void>();
let isUnwritable = false;

function notify(): void {
  listeners.forEach((listener) => listener());
}

function markUnwritable(): void {
  if (isUnwritable) return;
  isUnwritable = true;
  notify();
}

const storage = createFileStorage(BOARD_PREFS_FILE, undefined, { onWriteFailed: markUnwritable, label: BOARD_PREFS_LABEL, code: BOARD_PREFS_CODE });

/**
 * What the map boards keep on this phone (loadouts and pins), one text value per name. A value that can't be written
 * lasts until the app closes, and `useBoardPrefsUnwritable` says so.
 */
export const boardPrefs = {
  read: (key: string): string | null => storage.read(key),
  write(key: string, value: string): void {
    storage.write(key, value);
    notify();
  },
  remove(key: string): void {
    storage.remove(key);
    notify();
  },
};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The text saved under `key`, or null; the screen redraws when it changes. */
export function useBoardPref(key: string): string | null {
  return useSyncExternalStore(subscribe, () => storage.read(key));
}

/** Whether a save has failed since the app opened, so what was just kept won't be there next time. */
export function useBoardPrefsUnwritable(): boolean {
  return useSyncExternalStore(subscribe, () => isUnwritable);
}
