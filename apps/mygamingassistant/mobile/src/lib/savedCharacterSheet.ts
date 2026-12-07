import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { SAVED_SHEET_FILE, SAVED_SHEET_KEY, SAVED_SHEET_MAX_CHARS, SAVED_SHEET_VERSION } from "../constants/wowCharacter";
import type { SavedCharacterSheet } from "../types/SavedCharacterSheet";
import { parseSavedCharacterSheet } from "../utils/parseSavedCharacterSheet";
import { appBuildId } from "../utils/appBuildId";
import { createFileStorage } from "./wowPlatform/createFileStorage";

const storage = createFileStorage(SAVED_SHEET_FILE, Paths.cache);
const listeners = new Set<() => void>();
let cached: { text: string | null; sheet: SavedCharacterSheet | null } | null = null;
// What was last dropped, in memory only (gone when the app closes, never on the device), so that undoing "Stop using"
// gets the sheet back even with no connection to fetch it again.
let dropped: SavedCharacterSheet | null = null;

function notify(): void {
  listeners.forEach((listener) => listener());
}

/** The saved sheet, the same object until what is saved changes. */
function readSavedSheet(): SavedCharacterSheet | null {
  const text = storage.read(SAVED_SHEET_KEY);
  if (!cached || cached.text !== text) cached = { text, sheet: parseSavedCharacterSheet(text, appBuildId()) };
  return cached.sheet;
}

/**
 * Keeps `character` as the one saved sheet, replacing any other. One that takes more than the limit in the file isn't
 * kept, and the one already saved stays.
 */
export function saveCharacterSheet(character: CharacterResponse, savedAt: number): void {
  const entry: SavedCharacterSheet = { version: SAVED_SHEET_VERSION, build: appBuildId(), slug: character.slug, savedAt, character };
  const text = JSON.stringify(entry);
  // The file holds the entry as a string inside JSON, which escapes it.
  if (JSON.stringify(text).length > SAVED_SHEET_MAX_CHARS) return;
  storage.write(SAVED_SHEET_KEY, text);
  // Already known, so the next read doesn't parse the whole entry again.
  cached = { text: storage.read(SAVED_SHEET_KEY), sheet: entry };
  notify();
}

/** Removes the saved sheet for good. */
export function discardSavedCharacterSheet(): void {
  dropped = null;
  storage.remove(SAVED_SHEET_KEY);
  notify();
}

/** Removes the saved sheet from the device, remembering it until the app closes for an undo. */
export function dropSavedCharacterSheet(): void {
  const sheet = readSavedSheet();
  discardSavedCharacterSheet();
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

/** The sheet saved for `slug`, or null: another character's isn't it. */
export function useSavedCharacterSheetFor(slug: string | null): SavedCharacterSheet | null {
  const saved = useSavedCharacterSheet();
  return slug && saved?.slug === slug ? saved : null;
}
