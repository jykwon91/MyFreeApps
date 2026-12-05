import { TONE_NAME, type ToneName } from "../../../types/shared/toneName";
import type { SkillColor } from "../../../types/gathering/skillColor";

/** What each skill colour says. Orange and yellow share a tone: the colour's word tells them apart. */
export const SKILL_COLOR_TONES: Readonly<Record<SkillColor, ToneName>> = {
  red: TONE_NAME.danger,
  orange: TONE_NAME.warning,
  yellow: TONE_NAME.warning,
  green: TONE_NAME.success,
  grey: TONE_NAME.neutral,
};
