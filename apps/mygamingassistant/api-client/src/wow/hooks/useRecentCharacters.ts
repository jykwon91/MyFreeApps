import { useSyncExternalStore } from "react";
import { RECENT_CHARACTERS_STORAGE_KEY } from "../data/character/characterConfig";
import { parseRecentCharacters, withRecentCharacter, withRecentCharacterAt, withoutRecentCharacter } from "../lib/character/recentCharacters";
import { createStoredListeners } from "../lib/platform/createStoredListeners";
import { createStoredValue } from "../lib/platform/createStoredValue";

// One store for every caller: on the phone the screen under the one that remembers a name stays mounted.
const stored = createStoredValue<string[]>(RECENT_CHARACTERS_STORAGE_KEY, parseRecentCharacters, []);
const listeners = createStoredListeners([RECENT_CHARACTERS_STORAGE_KEY]);

function remember(slug: string): void {
  stored.write(withRecentCharacter(stored.read(), slug));
  listeners.notify();
}

/** Takes the name off the list; what it returns puts it back where it was. */
function forget(slug: string): () => void {
  const before = stored.read();
  const index = before.indexOf(slug);
  stored.write(withoutRecentCharacter(before, slug));
  listeners.notify();
  return () => {
    stored.write(withRecentCharacterAt(stored.read(), slug, Math.max(index, 0)));
    listeners.notify();
  };
}

/** The characters looked up on this device (slugs, most recent first), a way to add one and a way to forget one. */
export function useRecentCharacters(): [string[], (slug: string) => void, (slug: string) => () => void] {
  const recent = useSyncExternalStore(listeners.subscribe, stored.read);
  return [recent, remember, forget];
}
