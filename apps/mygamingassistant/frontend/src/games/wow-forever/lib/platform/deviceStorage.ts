/**
 * JSON values kept on this device.
 *
 * Storage can be unavailable (private mode, disabled cookies, quota) or hold a
 * value from an older version; either way the page must keep working, so reads
 * fall back to the default and writes fail silently (the setting just won't
 * persist). Values are validated by the caller's `parse`.
 */
import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";

export function readStored<T>(key: string, parse: (raw: unknown) => T | null, fallback: T): T {
  const raw = readStoredText(key);
  if (raw === null) return fallback;
  try {
    return parse(JSON.parse(raw)) ?? fallback;
  } catch {
    return fallback;
  }
}

/** The stored string itself, for stores that compare it to spot a change. */
export function readStoredText(key: string): string | null {
  return getWowPlatform().storage.read(key);
}

export function writeStored(key: string, value: unknown): void {
  let text: string;
  try {
    text = JSON.stringify(value);
  } catch {
    return;
  }
  getWowPlatform().storage.write(key, text);
}

export function removeStored(key: string): void {
  getWowPlatform().storage.remove(key);
}

/** Runs `listener` when another tab changed one of `keys` (or cleared everything). */
export function onStoredElsewhere(keys: readonly string[], listener: () => void): () => void {
  return getWowPlatform().storage.subscribe((key) => {
    if (key === null || keys.includes(key)) listener();
  });
}
