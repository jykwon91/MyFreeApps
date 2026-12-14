import type { EquippedEffect } from '../EquippedEffect';
import { SET_EFFECT_SLOT } from '../config/slots';

const key = (effect: EquippedEffect) => `${effect.source}\n${effect.text}`;

/**
 * The not-modelled effects a change brings in and takes away: those of the slots it changed, and the
 * set bonuses it starts or ends (a set bonus belongs to no one slot).
 */
export function notCountedChange<Effect extends EquippedEffect>(
  before: readonly Effect[],
  after: readonly Effect[],
  changedSlots: readonly string[],
): { readonly gained: Effect[]; readonly lost: Effect[] } {
  const only = (effects: readonly Effect[], other: readonly Effect[]) => {
    const kept = new Set(other.filter((effect) => effect.slot === SET_EFFECT_SLOT).map(key));
    return effects.filter(
      (effect) =>
        changedSlots.includes(effect.slot) || (effect.slot === SET_EFFECT_SLOT && !kept.has(key(effect))),
    );
  };
  return { gained: only(after, before), lost: only(before, after) };
}
