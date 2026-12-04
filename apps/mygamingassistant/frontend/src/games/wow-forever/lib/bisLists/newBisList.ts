import { cleanBisListName } from "@/games/wow-forever/lib/bisLists/bisListName";
import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";
import type { BisList } from "@/games/wow-forever/types/bisLists/bisList";
import type { SharedBisList } from "@/games/wow-forever/types/bisLists/sharedBisList";

/** A browser-local list id (not a secret; only unique among this browser's lists). */
export function newBisListId(): string {
  return getWowPlatform().randomUuid();
}

/** A saved list from its shareable part. */
export function makeBisList(from: SharedBisList, id: string, now: number): BisList {
  return { ...from, name: cleanBisListName(from.name), id, obtained: [], updatedAt: now };
}
