import type { ClassId } from '../../vendor/simforever/src/game/character/ids';
import { IRRELEVANT_EFFECT_RULES } from '../config/irrelevantEffects';
import type { IrrelevantRule } from '../types/IrrelevantRule';

/**
 * The rule that makes this line irrelevant, if one does. Without a class, a rule with exceptions
 * still matches (the coverage report shows them); with one, it doesn't for the classes it names.
 */
export function irrelevantRuleFor(text: string, characterClass?: ClassId): IrrelevantRule | undefined {
  return IRRELEVANT_EFFECT_RULES.find(
    (rule) => rule.pattern.test(text) && !(characterClass && rule.exceptFor?.includes(characterClass)),
  );
}
