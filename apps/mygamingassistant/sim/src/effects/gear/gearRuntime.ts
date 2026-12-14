/**
 * The pieces gear effects are built from: rolls, cooldowns, proc damage and timed loops.
 *
 * Every helper takes the fight's own `SimulationContext`, so a seeded fight rolls the same numbers
 * every time; and every piece of state (a cooldown, a Use's timer) lives in a closure that one
 * fight's build creates, never at module level.
 */
import type {
  AbilityCastEvent,
  AttackEvent,
  AttackOutcome,
  AuraDefinition,
  Combatant,
  DamageSchool,
  Milliseconds,
  SimulationContext,
  WeaponSlot,
} from '../../../vendor/simforever/src/engine';
import { createEvent, dealDamage, EventPriority, isSpellForGcd, seconds } from '../../../vendor/simforever/src/engine';
import { ppmChance } from '../../../vendor/simforever/src/game/items/procs';
import type { WornLine } from '../../types/WornLine';

export function minutes(value: number): Milliseconds {
  return seconds(value * 60);
}

/** Every outcome that put a blow on its target. A blocked blow still lands. */
export const LANDED: readonly AttackOutcome[] = ['hit', 'crit', 'glance', 'crush', 'block'];

/** Every outcome, for an effect that reads an attempt rather than a hit ("on melee attack"). */
export const ANY_OUTCOME: readonly AttackOutcome[] = ['miss', 'dodge', 'parry', ...LANDED];

/** A boss's melee swing at this character: what "when struck in combat" reads. */
export function struckInMelee(attack: AttackEvent): boolean {
  return attack.attackTable === 'melee-received';
}

export function rolls(context: SimulationContext, chance: number): boolean {
  return context.rng.nextFloat(0, 1) < chance;
}

/** "Can only occur once every 45 sec.": true, and the cooldown starts, when it is ready. */
export function internalCooldown(ms: Milliseconds): (context: SimulationContext) => boolean {
  let readyAt = 0;
  return (context) => {
    const now = context.clock.now();
    if (now < readyAt) return false;
    readyAt = now + ms;
    return true;
  };
}

/** A finished spell cast: what "your spellcasts" reads. A channel counts once, at its end. */
export function isSpellcast(cast: AbilityCastEvent): boolean {
  return cast.final && isSpellForGcd(cast.ability);
}

/** The global cooldown a spell with no cast time still takes. */
const MIN_CAST_SECONDS = 1.5;

/** A per-minute rate read off casts: spread over the cast time, or the global cooldown at the least. */
export function castPpmChance(cast: AbilityCastEvent, ppm: number): number {
  return ppmChance(Math.max((cast.ability.castTimeMs ?? 0) / 1000, MIN_CAST_SECONDS), ppm);
}

/** The id this line's damage, mana or aura goes under: one per line worn, so two never merge. */
export function effectId(line: WornLine, ruleId: string): string {
  return `gear:${line.slot}:${ruleId}`;
}

/** A proc's damage: a flat roll between `min` and `max`, with no attack table of its own. */
export function procDamage(
  context: SimulationContext,
  source: Combatant,
  target: Combatant,
  options: { readonly id: string; readonly name: string; readonly school: DamageSchool; readonly min: number; readonly max: number; readonly periodic?: boolean },
): number {
  return dealDamage(context, {
    source,
    target,
    abilityId: options.id,
    abilityName: options.name,
    school: options.school,
    baseAmount: context.rng.nextInt(options.min, options.max),
    ...(options.periodic ? { periodic: true } : {}),
  }).amount;
}

/** Run `tick` every `intervalMs` from now until the fight ends, the first one interval from now. */
export function every(context: SimulationContext, name: string, intervalMs: Milliseconds, tick: (context: SimulationContext) => void): void {
  const next = (ctx: SimulationContext) => {
    tick(ctx);
    ctx.schedule(intervalMs, createEvent(name, EventPriority.Regeneration, next));
  };
  context.schedule(intervalMs, createEvent(name, EventPriority.Regeneration, next));
}

/** `count` ticks, `intervalMs` apart, the first one interval from now: a damage or heal over time. */
export function scheduleTicks(
  context: SimulationContext,
  name: string,
  count: number,
  intervalMs: Milliseconds,
  tick: (context: SimulationContext) => void,
): void {
  for (let index = 1; index <= count; index++) {
    context.schedule(index * intervalMs, createEvent(name, EventPriority.Periodic, tick));
  }
}

/** How often a Use waiting for a reason to be used (a mana deficit) looks again. */
export const USE_CHECK_INTERVAL_MS = 1000;

/**
 * A Use on its cooldown: used the first moment `worthUsing` says so (at the pull, for a buff), then
 * again once the cooldown is over and it is worth it again.
 */
export function useOnCooldown(options: {
  readonly id: string;
  readonly name: string;
  readonly cooldownMs: Milliseconds;
  readonly worthUsing?: (actor: Combatant) => boolean;
  readonly use: (context: SimulationContext, actor: Combatant) => void;
}): AuraDefinition {
  return {
    id: options.id,
    name: options.name,
    durationMs: 0,
    onApply: (context, aura) => {
      const actor = context.combatant(aura.targetId);
      if (!actor) return;
      const attempt = (ctx: SimulationContext) => {
        if (actor.isAlive && (options.worthUsing?.(actor) ?? true)) {
          options.use(ctx, actor);
          ctx.schedule(options.cooldownMs, createEvent(options.name, EventPriority.Decision, attempt));
          return;
        }
        ctx.schedule(USE_CHECK_INTERVAL_MS, createEvent(options.name, EventPriority.Decision, attempt));
      };
      attempt(context);
    },
  };
}

/** The weapon a "Chance on hit" line on an item in this slot belongs to. */
export function weaponSlotOf(slot: string): WeaponSlot | undefined {
  if (slot === 'mainHand' || slot === 'twoHand') return 'mainHand';
  if (slot === 'offHand') return 'offHand';
  if (slot === 'ranged') return 'ranged';
  return undefined;
}

/** "N" or "N to M" as a range. */
export function range(text: string): { readonly min: number; readonly max: number } {
  const [min, max] = text.split(' to ').map(Number);
  return { min: min!, max: max ?? min! };
}

export const SCHOOLS: Readonly<Record<string, DamageSchool>> = {
  Physical: 'physical',
  Holy: 'holy',
  Fire: 'fire',
  Nature: 'nature',
  Frost: 'frost',
  Shadow: 'shadow',
  Arcane: 'arcane',
};
