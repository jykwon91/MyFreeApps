import { MAX_CRAFT_SKILL, parseSkill } from "@/games/wow-forever/crafting/craftRoute";
import { isCraftingProfession, isGatheringProfession } from "@/games/wow-forever/lib/guideProfession";
import { readStored } from "@/games/wow-forever/lib/platform/deviceStorage";
import type { SkilledProfession } from "@/games/wow-forever/types/professions/skilledProfession";

export const CRAFT_SKILL_STORAGE_KEY = "mga.wowForever.professions.skill.v1";
export const SKILL_PARAM = "skill";

type StoredSkills = Partial<Record<SkilledProfession, number>>;

function isSkilledProfession(key: string): key is SkilledProfession {
  return isCraftingProfession(key) || isGatheringProfession(key);
}

/** The saved object is one skill per profession; keys that aren't a skilled profession are dropped. */
export function parseSavedSkills(raw: unknown): StoredSkills | null {
  if (typeof raw !== "object" || raw === null) return null;
  const out: StoredSkills = {};
  for (const [key, value] of Object.entries(raw)) {
    const skill = parseSkill(value);
    if (skill !== null && isSkilledProfession(key)) out[key] = skill;
  }
  return out;
}

/** A typed skill above the cap means "maxed"; below 1 or not a whole number means none. */
export function clampSkill(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return parseSkill(Math.min(Math.round(value), MAX_CRAFT_SKILL));
}

/** The skill you saved on a profession's guide; null when you haven't typed one. */
export function readSavedSkill(profession: SkilledProfession): number | null {
  return readStored(CRAFT_SKILL_STORAGE_KEY, parseSavedSkills, {})[profession] ?? null;
}
