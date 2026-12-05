import { SKILL_COLOR_TONES } from "../data/professions/gathering/skillColorTones";
import type { SkillColor } from "../types/gathering/skillColor";
import type { ToneName } from "../types/shared/toneName";

/** What a node's or recipe's colour says. */
export function skillColorKey(color: SkillColor): ToneName {
  return SKILL_COLOR_TONES[color];
}
