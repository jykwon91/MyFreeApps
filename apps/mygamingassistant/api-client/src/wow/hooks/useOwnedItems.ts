import { useMemo } from "react";
import { useAdvisorUploads } from "./useAdvisorUploads";
import { useNow } from "./useNow";
import { usePlayerSettings } from "./usePlayerSettings";
import { useSelectedCharacter } from "./useSelectedCharacter";
import { buildOwnedItems } from "../lib/owned/buildOwnedItems";
import type { WowClassId } from "../data/classes";
import type { OwnedItems } from "../types/owned/ownedItems";

const CLOCK_MS = 60_000;

/**
 * What the selected character has: worn gear live from Blizzard, bags, bank and mail from the last
 * Syndicator file they added (kept on this device). `classId` is the class the page plans for.
 */
export function useOwnedItems(classId: WowClassId): OwnedItems {
  const [player] = usePlayerSettings();
  const { name, character } = useSelectedCharacter();
  const [uploads] = useAdvisorUploads();
  const now = useNow(CLOCK_MS);
  const sameClass = player.classId === classId;
  return useMemo(
    () =>
      buildOwnedItems({
        character: name,
        sameClass,
        worn: character ? character.items.map((i) => i.item_id) : null,
        bags: name ? (uploads.bags[name.toLowerCase()] ?? null) : null,
        now,
      }),
    [name, sameClass, character, uploads, now],
  );
}
