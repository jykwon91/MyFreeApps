import { isRecord } from "@platform/core/utils/isRecord";
import { SAVED_QUESTS_VERSION } from "../constants/wowDungeons";
import type { SavedCompletedQuests } from "../types/SavedCompletedQuests";

/** A saved list read back, or null when it isn't this build's or version's, or is damaged (a list with anything but whole numbers in it). */
export function parseSavedCompletedQuests(text: string | null, build: string): SavedCompletedQuests | null {
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.version !== SAVED_QUESTS_VERSION || raw.build !== build) return null;
  const { slug, savedAt, ids } = raw;
  if (typeof slug !== "string" || typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
  if (!Array.isArray(ids) || !ids.every((id) => Number.isInteger(id))) return null;
  return { version: SAVED_QUESTS_VERSION, build, slug, savedAt, ids: ids as number[] };
}
