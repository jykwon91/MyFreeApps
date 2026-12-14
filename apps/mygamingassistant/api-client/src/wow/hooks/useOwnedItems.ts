import { useMemo } from "react";
import { useAdvisorUploads } from "./useAdvisorUploads";
import { usePlayerSettings } from "./usePlayerSettings";
import { useSelectedCharacter } from "./useSelectedCharacter";
import { buildOwnedItems } from "../lib/owned/buildOwnedItems";
import type { WowClassId } from "../data/classes";
import type { OwnedItems } from "../types/owned/ownedItems";

/**
 * What the selected character has: worn gear live from Blizzard, bags, bank and mail from the last
 * Syndicator file they added (kept on this device). `classId` is the class the page plans for.
 */
export function useOwnedItems(classId: WowClassId): OwnedItems {
  const [player] = usePlayerSettings();
  const { name, character } = useSelectedCharacter();
  const [uploads] = useAdvisorUploads();
  const sameClass = player.classId === classId;
  return useMemo(
    () =>
      buildOwnedItems({
        character: name,
        sameClass,
        worn: character ? character.items.map((i) => i.item_id) : [],
        bags: name ? (uploads.bags[name.toLowerCase()] ?? null) : null,
      }),
    [name, sameClass, character, uploads],
  );
}
