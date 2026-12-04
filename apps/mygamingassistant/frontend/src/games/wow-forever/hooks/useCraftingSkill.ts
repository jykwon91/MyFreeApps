import { useCallback, useMemo } from "react";
import { parseSkill } from "@/games/wow-forever/crafting/craftRoute";
import { useSelectedCharacter } from "@/games/wow-forever/hooks/useSelectedCharacter";
import { characterSkillIn } from "@/games/wow-forever/lib/character/characterSkill";
import { readStored, writeStored } from "@/games/wow-forever/lib/platform/deviceStorage";
import { CRAFT_SKILL_STORAGE_KEY, SKILL_PARAM, clampSkill, parseSavedSkills, readSavedSkill } from "@/games/wow-forever/lib/professions/savedSkill";
import type { CharacterDefaultState } from "@/games/wow-forever/types/character/characterDefaultState";
import type { SkilledProfession } from "@/games/wow-forever/types/professions/skilledProfession";
import { useWowSearchParams } from "@/games/wow-forever/hooks/useWowSearchParams";

/**
 * Your skill in a crafting or gathering profession. A `?skill=` link wins for
 * that visit without overwriting what you saved; typing a skill saves it per profession and wins
 * over the selected character's own skill until another character is picked or it is reset (clearing the box).
 * The third value is the reset, null with no character (or one that hasn't learned the profession).
 */
export function useCraftingSkill(
  profession: SkilledProfession,
): [number | null, (skill: number | null) => void, CharacterDefaultState | null] {
  const [params, setParams] = useWowSearchParams();
  const { name, character } = useSelectedCharacter();
  const fromUrl = parseSkill(params.get(SKILL_PARAM));
  const saved = readSavedSkill(profession);
  const fromCharacter = character ? characterSkillIn(character, profession) : null;
  const skill = fromUrl ?? saved ?? fromCharacter;

  const update = useCallback(
    (next: number | null) => {
      const value = clampSkill(next);
      const stored = { ...readStored(CRAFT_SKILL_STORAGE_KEY, parseSavedSkills, {}) };
      if (value === null) delete stored[profession];
      else stored[profession] = value;
      writeStored(CRAFT_SKILL_STORAGE_KEY, stored);
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          if (value === null) out.delete(SKILL_PARAM);
          else out.set(SKILL_PARAM, String(value));
          return out;
        },
        { replace: true },
      );
    },
    [profession, setParams],
  );

  const reset = useMemo((): CharacterDefaultState | null => {
    if (!name || fromCharacter === null) return null;
    const typed = fromUrl ?? saved;
    return { characterName: name, overridden: typed !== null && typed !== fromCharacter, reset: () => update(null) };
  }, [name, fromCharacter, fromUrl, saved, update]);

  return [skill, update, reset];
}
