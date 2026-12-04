import { VOTER_ID_STORAGE_KEY } from "@/games/wow-forever/data/featureRequests/suggestStorageKeys";
import { readStored, writeStored } from "@/games/wow-forever/lib/platform/deviceStorage";
import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Kept for the page's life when storage is blocked, so votes in this visit still toggle.
let memoryVoterId: string | null = null;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/**
 * This browser's anonymous voter id: a random UUID made on first use and kept in localStorage.
 * It identifies nobody — the server keeps only an HMAC of it per story, so a vote can be toggled.
 */
export function getVoterId(): string {
  const stored = readStored(VOTER_ID_STORAGE_KEY, (raw) => (isUuid(raw) ? raw : null), null);
  if (stored !== null) return stored;
  if (memoryVoterId === null) memoryVoterId = getWowPlatform().randomUuid();
  writeStored(VOTER_ID_STORAGE_KEY, memoryVoterId);
  return memoryVoterId;
}
