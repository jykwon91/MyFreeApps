import { CHARACTER_PAGE_PATH } from "../../data/character/characterConfig";

/** "Test Character" (or "test-character") → "test-character": Blizzard's address for a Forever character. */
const NAME_PART = /^\p{L}{2,24}$/u;

export function characterSlugFromName(input: string): string | null {
  const parts = input.trim().toLowerCase().split(/[\s-]+/).filter(Boolean);
  if (parts.length !== 2 || !parts.every((part) => NAME_PART.test(part))) return null;
  return parts.join("-");
}

/** "test-character" → "Test Character", for a remembered name shown before its sheet loads. */
export function characterNameFromSlug(slug: string): string {
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** A character's page, by the slug Blizzard addresses them with. */
export function characterHref(slug: string): string {
  return `${CHARACTER_PAGE_PATH}/${slug}`;
}
