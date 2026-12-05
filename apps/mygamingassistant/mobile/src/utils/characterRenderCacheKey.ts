import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_RENDER_FRESH_MS } from "../constants/wowCharacter";

/**
 * What the kept copy of a picture is filed under; its address never changes. A new log out is fetched at once.
 * The server's picture can be older than the log out it is answered with, so no copy outlives the server's own.
 */
export function characterRenderCacheKey({ slug, last_login }: CharacterResponse, answeredAt: number): string {
  return `${slug}@${last_login}@${Math.floor(answeredAt / CHARACTER_RENDER_FRESH_MS)}`;
}
