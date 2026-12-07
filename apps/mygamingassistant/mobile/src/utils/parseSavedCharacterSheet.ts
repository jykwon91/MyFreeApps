import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { SAVED_SHEET_VERSION } from "../constants/wowCharacter";
import type { SavedCharacterSheet } from "../types/SavedCharacterSheet";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A saved sheet read back, or null when it isn't this version's or is missing what the sheet draws from. */
export function parseSavedCharacterSheet(text: string | null): SavedCharacterSheet | null {
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.version !== SAVED_SHEET_VERSION) return null;
  const { slug, savedAt, character } = raw;
  if (typeof slug !== "string" || typeof savedAt !== "number" || !Number.isFinite(savedAt) || !isRecord(character)) return null;
  const hasSheetFields =
    character.slug === slug &&
    typeof character.name === "string" &&
    typeof character.surname === "string" &&
    typeof character.level === "number" &&
    typeof character.race === "string" &&
    typeof character.class_name === "string" &&
    typeof character.has_render === "boolean" &&
    Array.isArray(character.items) &&
    isRecord(character.collections);
  if (!hasSheetFields) return null;
  return { version: SAVED_SHEET_VERSION, slug, savedAt, character: character as unknown as CharacterResponse };
}
