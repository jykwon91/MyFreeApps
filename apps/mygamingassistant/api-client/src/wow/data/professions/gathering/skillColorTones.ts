import { TONE_NAME, type ToneName } from "../../../types/shared/toneName";
import type { SkillColor } from "../../../types/gathering/skillColor";

/** What each skill colour says, one tone per colour. */
export const SKILL_COLOR_TONES: Readonly<Record<SkillColor, ToneName>> = {
  red: TONE_NAME.danger,
  orange: TONE_NAME.warning,
  yellow: TONE_NAME.caution,
  green: TONE_NAME.success,
  grey: TONE_NAME.muted,
};
