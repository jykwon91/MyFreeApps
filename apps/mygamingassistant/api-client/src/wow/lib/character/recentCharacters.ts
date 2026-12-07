import { RECENT_CHARACTERS_MAX } from "../../data/character/characterConfig";
import { characterSlugFromName } from "./characterSlug";

/** A stored list of slugs, kept only if it still reads as one. */
export function parseRecentCharacters(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const slugs = raw.filter((v): v is string => typeof v === "string" && characterSlugFromName(v) === v);
  return slugs.slice(0, RECENT_CHARACTERS_MAX);
}

/** `slug` first, then the rest without it, up to the cap. */
export function withRecentCharacter(recent: readonly string[], slug: string): string[] {
  return [slug, ...recent.filter((s) => s !== slug)].slice(0, RECENT_CHARACTERS_MAX);
}

/** `slug` back at `index` (or last, if the list has shrunk), up to the cap: where a forgotten name was. */
export function withRecentCharacterAt(recent: readonly string[], slug: string, index: number): string[] {
  const rest = recent.filter((s) => s !== slug);
  rest.splice(Math.min(index, rest.length), 0, slug);
  return rest.slice(0, RECENT_CHARACTERS_MAX);
}

/** The list without `slug`; the same list when it wasn't there. */
export function withoutRecentCharacter(recent: readonly string[], slug: string): string[] {
  return recent.filter((s) => s !== slug);
}
