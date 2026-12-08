import { Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { SAVED_QUESTS_FILE, SAVED_QUESTS_KEY, SAVED_QUESTS_MAX_CHARS, SAVED_QUESTS_VERSION } from "../constants/wowDungeons";
import type { SavedCompletedQuests } from "../types/SavedCompletedQuests";
import { appBuildId } from "../utils/appBuildId";
import { parseSavedCompletedQuests } from "../utils/parseSavedCompletedQuests";
import { createFileStorage } from "./wowPlatform/createFileStorage";

const storage = createFileStorage(SAVED_QUESTS_FILE, Paths.cache);
const listeners = new Set<() => void>();
let cached: { text: string | null; saved: SavedCompletedQuests | null } | null = null;
// What was last dropped, in memory only (gone when the app closes, never on the device), so that undoing "Stop using"
// gets the list back even with no connection to fetch it again.
let dropped: SavedCompletedQuests | null = null;

function notify(): void {
  listeners.forEach((listener) => listener());
}

function readSaved(): SavedCompletedQuests | null {
  const text = storage.read(SAVED_QUESTS_KEY);
  if (!cached || cached.text !== text) cached = { text, saved: parseSavedCompletedQuests(text, appBuildId()) };
  return cached.saved;
}

/** Keeps `ids` as the one saved list, replacing any other. One that takes more than the limit in the file isn't kept, and the one already saved stays. */
export function saveCompletedQuests(slug: string, ids: readonly number[], savedAt: number): void {
  const entry: SavedCompletedQuests = { version: SAVED_QUESTS_VERSION, build: appBuildId(), slug, savedAt, ids };
  const text = JSON.stringify(entry);
  // The file holds the entry as a string inside JSON, which escapes it.
  if (JSON.stringify(text).length > SAVED_QUESTS_MAX_CHARS) return;
  storage.write(SAVED_QUESTS_KEY, text);
  cached = { text: storage.read(SAVED_QUESTS_KEY), saved: entry };
  notify();
}

/** Removes the saved list for good. */
export function discardSavedCompletedQuests(): void {
  dropped = null;
  storage.remove(SAVED_QUESTS_KEY);
  notify();
}

/** Removes the saved list from the device, remembering it until the app closes for an undo. */
export function dropSavedCompletedQuests(): void {
  const saved = readSaved();
  discardSavedCompletedQuests();
  dropped = saved;
}

/** Puts back the dropped list of `slug` when it is selected again and nothing is saved. */
export function restoreDroppedCompletedQuests(slug: string): void {
  if (dropped?.slug !== slug || readSaved()) return;
  saveCompletedQuests(dropped.slug, dropped.ids, dropped.savedAt);
  dropped = null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** What is saved, or null. */
export function useSavedCompletedQuests(): SavedCompletedQuests | null {
  return useSyncExternalStore(subscribe, readSaved);
}
