import type { GearEffectRule } from '../types/GearEffectRule';
import { DAMAGE_PROC_RULES } from './gear/damageProcs';
import { STANDING_EFFECT_RULES } from './gear/standingEffects';
import { TRIGGERED_BUFF_RULES } from './gear/triggeredBuffs';
import { USE_EFFECT_RULES } from './gear/useEffects';

/**
 * Every effect line the simulator models beyond the engine's own, by wording. A line no rule (and no
 * irrelevance rule) matches stays listed as not modelled.
 */
export const GEAR_EFFECT_RULES: readonly GearEffectRule[] = [
  ...DAMAGE_PROC_RULES,
  ...TRIGGERED_BUFF_RULES,
  ...USE_EFFECT_RULES,
  ...STANDING_EFFECT_RULES,
];
