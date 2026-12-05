import { CHARACTER_API_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { characterRenderUrl } from "@mygamingassistant/api-client/wow/lib/character/characterRenderUrl";
import { API_BASE_URL } from "../constants/api";

/** A character's picture's full address. */
export function characterRenderUri(slug: string): string {
  return characterRenderUrl(slug, `${API_BASE_URL}${CHARACTER_API_PATH}`);
}
