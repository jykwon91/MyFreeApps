import type { EquippedEffect } from '../EquippedEffect';
import { SET_EFFECT_SLOT } from '../config/slots';
import type { NotCounted } from '../types/planner/NotCounted';

const key = (effect: EquippedEffect) => `${effect.source}\n${effect.text}`;

/**
 * The not-modelled effects a change brings in and takes away: those of the slots it changed, and the
 * set bonuses it starts or ends (a set bonus belongs to no one slot).
 */
export function notCountedChange(
  before: readonly EquippedEffect[],
  after: readonly EquippedEffect[],
  changedSlots: readonly string[],
): Pick<NotCounted, 'gained' | 'lost'> {
  const only = (effects: readonly EquippedEffect[], other: readonly EquippedEffect[]) => {
    const kept = new Set(other.filter((effect) => effect.slot === SET_EFFECT_SLOT).map(key));
    return effects.filter(
      (effect) =>
        changedSlots.includes(effect.slot) || (effect.slot === SET_EFFECT_SLOT && !kept.has(key(effect))),
    );
  };
  return { gained: only(after, before), lost: only(before, after) };
}
