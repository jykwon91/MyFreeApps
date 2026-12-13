import { useMemo } from "react";
import { usePlayerSettings } from "./usePlayerSettings";
import { useSelectedCharacter } from "./useSelectedCharacter";
import type { WowClassId } from "../data/classes";

/** Item ids the selected character wears, when the page is showing their class. */
export function useWornItemIds(classId: WowClassId): ReadonlySet<string> {
  const [player] = usePlayerSettings();
  const { character } = useSelectedCharacter();
  return useMemo(
    () => new Set(character && player.classId === classId ? character.items.map((i) => String(i.item_id)) : []),
    [character, player.classId, classId],
  );
}
