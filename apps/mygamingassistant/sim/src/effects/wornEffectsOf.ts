import { resolveCombatStyle } from '../../vendor/simforever/src/game/character/combatStyles';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import type { AssumedEffect } from '../AssumedEffect';
import type { EquippedEffect } from '../EquippedEffect';
import type { IrrelevantEffect } from '../IrrelevantEffect';
import { assumptionOf, gearEffectRuleFor } from './gearEffectRuleFor';
import { irrelevantRuleFor } from './irrelevantRuleFor';
import { type WornEffect, wornEffects } from './wornEffects';

function lines(profile: CharacterProfile): WornEffect[] {
  const { characterClass, combatStyle } = profile.character;
  return wornEffects(profile.equipment, resolveCombatStyle(characterClass, combatStyle));
}

function withoutOrigin({ origin: _origin, ...effect }: WornEffect): EquippedEffect {
  return effect;
}

/** What the result leaves out that could change it: no gear effect rule models it, and it is not irrelevant. */
export function unmodelledEffects(profile: CharacterProfile): EquippedEffect[] {
  return lines(profile)
    .filter((line) => !irrelevantRuleFor(line.text, profile.character.characterClass) && !gearEffectRuleFor(line))
    .map(withoutOrigin);
}

/** What the result leaves out because it can't change a fight, each with its rule. */
export function irrelevantEffects(profile: CharacterProfile): IrrelevantEffect[] {
  return lines(profile).flatMap((line) => {
    const rule = irrelevantRuleFor(line.text, profile.character.characterClass);
    return rule ? [{ ...withoutOrigin(line), rule: rule.id }] : [];
  });
}

/** What the result models on an assumption: a rate no source states, or a bonus the boss doesn't qualify for. */
export function assumedEffects(profile: CharacterProfile): AssumedEffect[] {
  return lines(profile).flatMap((line) => {
    if (irrelevantRuleFor(line.text, profile.character.characterClass)) return [];
    const found = gearEffectRuleFor(line);
    const assumption = found && assumptionOf(found.rule, found.match);
    return assumption ? [{ ...withoutOrigin(line), rule: found.rule.id, assumption }] : [];
  });
}
