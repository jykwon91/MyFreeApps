import { PHOTO_SWEEP_MIN_AGE_MS } from "../constants/photos";
import type { HeldPhotoEntry } from "../types/HeldPhotoEntry";

/**
 * The held photos nothing refers to any more: no outbox row (of any account) keeps them, and they are at least a
 * week old, so a photo picked a moment ago into a form still open is never taken. A file whose age is unknown stays.
 * `referencedUris` is null when the rows could not be read this launch: with no list of what is kept, nothing is taken.
 */
export function orphanedPhotoNames(entries: readonly HeldPhotoEntry[], referencedUris: readonly string[] | null, now: number): string[] {
  if (referencedUris === null) return [];
  const referenced = new Set(referencedUris.map((uri) => uri.slice(uri.lastIndexOf("/") + 1)));
  return entries
    .filter((entry) => !referenced.has(entry.name) && entry.modifiedAt !== null && now - entry.modifiedAt >= PHOTO_SWEEP_MIN_AGE_MS)
    .map((entry) => entry.name);
}
