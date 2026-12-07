import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { useSyncExternalStore } from "react";
import { SAVED_SHEET_FILE, SAVED_SHEET_KEY, SAVED_SHEET_MAX_CHARS, SAVED_SHEET_VERSION } from "../constants/wowCharacter";
import type { SavedCharacterSheet } from "../types/SavedCharacterSheet";
import { parseSavedCharacterSheet } from "../utils/parseSavedCharacterSheet";
import { savedSheetUsable } from "../utils/savedSheetUsable";
import { createFileStorage } from "./wowPlatform/createFileStorage";

const storage = createFileStorage(SAVED_SHEET_FILE);
const listeners = new Set<() => void>();
let cached: { text: string | null; sheet: SavedCharacterSheet | null } | null = null;

function notify(): void {
  listeners.forEach((listener) => listener());
}

/** The saved sheet, the same object until what is saved changes. */
function readSavedSheet(): SavedCharacterSheet | null {
  const text = storage.read(SAVED_SHEET_KEY);
  if (!cached || cached.text !== text) cached = { text, sheet: parseSavedCharacterSheet(text) };
  return cached.sheet;
}

/** Keeps `character` as the one saved sheet, replacing any other. Too large to keep: the one already saved stays. */
export function saveCharacterSheet(character: CharacterResponse, savedAt: number): void {
  const entry: SavedCharacterSheet = { version: SAVED_SHEET_VERSION, slug: character.slug, savedAt, character };
  const text = JSON.stringify(entry);
  if (text.length > SAVED_SHEET_MAX_CHARS) return;
  storage.write(SAVED_SHEET_KEY, text);
  notify();
}

// What was last dropped, in memory only (gone when the app closes, never on the device), so that undoing "Stop using"
// gets the sheet back even with no connection to fetch it again.
let dropped: SavedCharacterSheet | null = null;

/** Removes the saved sheet for good. */
export function clearSavedCharacterSheet(): void {
  dropped = null;
  storage.remove(SAVED_SHEET_KEY);
  notify();
}

/** Removes the saved sheet from the device, remembering it until the app closes for an undo. */
export function dropSavedCharacterSheet(): void {
  const sheet = readSavedSheet();
  clearSavedCharacterSheet();
  dropped = sheet;
}

/** Puts back the dropped sheet of `slug` when it is selected again and nothing is saved. */
export function restoreDroppedCharacterSheet(slug: string): void {
  if (dropped?.slug !== slug || readSavedSheet()) return;
  saveCharacterSheet(dropped.character, dropped.savedAt);
  dropped = null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** What is saved, or null. */
export function useSavedCharacterSheet(): SavedCharacterSheet | null {
  return useSyncExternalStore(subscribe, readSavedSheet);
}

/** The sheet saved for `slug`, only while its lookup failed because the server can't be reached. */
export function useOfflineCharacterSheet(slug: string | null, error: unknown): SavedCharacterSheet | null {
  const saved = useSavedCharacterSheet();
  if (!slug || !saved || saved.slug !== slug || !savedSheetUsable(error)) return null;
  return saved;
}
