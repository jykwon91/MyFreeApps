import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { SAVED_SHEET_VERSION } from "../constants/wowCharacter";
import type { SavedCharacterSheet } from "../types/SavedCharacterSheet";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const isListOrNull = (value: unknown) => value === null || Array.isArray(value);

/**
 * A saved sheet read back, or null when it isn't this build's or version's, or lacks the shape the sheet reads. The
 * build is the real guard against a file from an older shape; the checks here are for a file that was damaged. The
 * sheet's saved path is also guarded by `SavedSheetBoundary`, since not every field is checked.
 */
export function parseSavedCharacterSheet(text: string | null, build: string): SavedCharacterSheet | null {
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.version !== SAVED_SHEET_VERSION || raw.build !== build) return null;
  const { slug, savedAt, character } = raw;
  if (typeof slug !== "string" || typeof savedAt !== "number" || !Number.isFinite(savedAt) || !isRecord(character)) return null;
  const { collections } = character;
  const hasSheetFields =
    character.slug === slug &&
    typeof character.name === "string" &&
    typeof character.surname === "string" &&
    typeof character.level === "number" &&
    typeof character.race === "string" &&
    typeof character.class_name === "string" &&
    typeof character.has_render === "boolean" &&
    Array.isArray(character.items) &&
    isRecord(collections) &&
    isListOrNull(collections.mounts) &&
    isListOrNull(collections.pets) &&
    "stats" in character &&
    "talents" in character &&
    isListOrNull(character.reputations);
  if (!hasSheetFields) return null;
  return { version: SAVED_SHEET_VERSION, build, slug, savedAt, character: character as unknown as CharacterResponse };
}
