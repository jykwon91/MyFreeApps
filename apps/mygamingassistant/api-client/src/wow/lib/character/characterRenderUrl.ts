import { CHARACTER_API_BASE } from "../../data/character/characterConfig";

/** The character's render, cropped to them by the API (Blizzard's image, served from our origin); `base` is where the app reaches the characters. */
export function characterRenderUrl(slug: string, base: string = CHARACTER_API_BASE): string {
  return `${base}/${encodeURIComponent(slug)}/render.png`;
}
