import { useMemo } from "react";
import { useSelectedCharacter } from "./useSelectedCharacter";
import { characterClassId } from "../lib/character/characterClassId";
import { characterSkills } from "../lib/professions/skillRequirement";
import type { WowClassId } from "../data/classes";
import type { ProfessionSkill } from "../types/professionSkill";

/**
 * The selected character's professions, for a page showing gear for `classId`. Null (not known) with no
 * character, when Blizzard didn't send them, or when the page is showing another class.
 */
export function useCharacterSkills(classId: WowClassId): ProfessionSkill[] | null {
  const { character } = useSelectedCharacter();
  return useMemo(
    () => (character && characterClassId(character.class_name ?? "") === classId ? characterSkills(character) : null),
    [character, classId],
  );
}
