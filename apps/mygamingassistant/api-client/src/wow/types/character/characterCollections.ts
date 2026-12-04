import type { CharacterCollectible } from "./characterCollectible";

/** `CharacterResponse.collections`: each list null when Blizzard failed to send it. */
export interface CharacterCollections {
  mounts: CharacterCollectible[] | null;
  pets: CharacterCollectible[] | null;
}
