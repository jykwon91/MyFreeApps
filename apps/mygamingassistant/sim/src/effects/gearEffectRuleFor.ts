import type { GearEffectRule } from '../types/GearEffectRule';
import type { WornLine } from '../types/WornLine';
import { GEAR_EFFECT_RULES } from './gearEffectRules';

/** The rule that models this worn line, and its match; undefined when none does. */
export function gearEffectRuleFor(line: WornLine): { readonly rule: GearEffectRule; readonly match: RegExpMatchArray } | undefined {
  for (const rule of GEAR_EFFECT_RULES) {
    const match = line.text.match(rule.pattern);
    if (match && (rule.appliesTo?.(line) ?? true)) return { rule, match };
  }
  return undefined;
}

/** What the rule takes for granted for this line, if anything. */
export function assumptionOf(rule: GearEffectRule, match: RegExpMatchArray): string | undefined {
  return typeof rule.assumption === 'function' ? rule.assumption(match) : rule.assumption;
}
