import type { WowVisitStorage } from "@mygamingassistant/api-client/wow/types/platform/wowVisitStorage";

/** Text kept in memory, forgotten when the app closes. */
export function createMemoryStorage(): WowVisitStorage {
  const kept = new Map<string, string>();
  return {
    read: (key) => kept.get(key) ?? null,
    write: (key, text) => {
      kept.set(key, text);
    },
    remove: (key) => {
      kept.delete(key);
    },
  };
}
