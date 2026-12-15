/**
 * A resistance fight: the member's own fight against the raid boss (`trainingDummyEncounter`), with
 * the school's boss spells landing on them (`config/resistFights.ts`), their worn resistance to that
 * school on them, and the assumed healer and revive whatever their role.
 */
import type { Combatant, Reaction, SimulationConfig, SimulationContext } from '../../vendor/simforever/src/engine';
import { createEvent, dealDamage, EventPriority, seconds } from '../../vendor/simforever/src/engine';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { PRIMARY_TARGET_ID, trainingDummyEncounter } from '../../vendor/simforever/src/simulator/trainingDummyEncounter';
import { resistFight } from '../config/resistFights';
import { LANDED, struckInMelee } from '../effects/gear/gearRuntime';
import type { ResistHit } from '../../../api-client/src/wow/types/guild/sim/resistHit';
import type { ResistSchool } from '../types/resist/ResistSchool';
import { wornResistance } from './wornResistances';

const abilityId = (hit: ResistHit) => `resist:${hit.spellId}`;

function strike(context: SimulationContext, boss: Combatant, player: Combatant, school: ResistSchool, hit: ResistHit, amount: { min: number; max: number }, periodic = false): void {
  if (!player.isAlive || context.hasEnded) return;
  dealDamage(context, {
    source: boss,
    target: player,
    abilityId: abilityId(hit),
    abilityName: hit.name,
    school,
    baseAmount: context.rng.nextInt(amount.min, amount.max),
    // The figure is the spell's: the sim boss's rising melee damage doesn't grow it.
    ignoresAttackerDamageScaling: true,
    ...(periodic ? { periodic: true } : {}),
  });
}

/** The hit, then its ticks; a new hit replaces the ticks still to come. Per fight: built in the fight's factory. */
function landHit(school: ResistSchool, hit: ResistHit): (context: SimulationContext, boss: Combatant, player: Combatant) => void {
  let ticksUntil = 0;
  let ticking = false;
  return (context, boss, player) => {
    strike(context, boss, player, school, hit, hit);
    const { overTime } = hit;
    if (!overTime) return;
    const interval = seconds(overTime.everySeconds);
    ticksUntil = context.clock.now() + seconds(overTime.seconds);
    if (ticking) return;
    ticking = true;
    const tick = (ctx: SimulationContext) => {
      if (ctx.clock.now() > ticksUntil || ctx.hasEnded) {
        ticking = false;
        return;
      }
      strike(ctx, boss, player, school, hit, { min: overTime.perTick, max: overTime.perTick }, true);
      ctx.schedule(interval, createEvent(hit.name, EventPriority.Periodic, tick));
    };
    context.schedule(interval, createEvent(hit.name, EventPriority.Periodic, tick));
  };
}

function hitsFor(profile: CharacterProfile, school: ResistSchool): readonly ResistHit[] {
  const tanking = profile.encounter.targetAttacks;
  return resistFight(school).hits.filter((hit) => hit.who === 'everyone' || tanking);
}

export function resistEncounter(profile: CharacterProfile, school: ResistSchool, seed: number): SimulationConfig {
  const hits = hitsFor(profile, school);
  const resistance = wornResistance(profile, school);
  const meleeHits = hits.filter((hit) => hit.onMeleeHit);
  const reactions = (): Reaction[] =>
    meleeHits.map((hit) => {
      const land = landHit(school, hit);
      return {
        id: abilityId(hit),
        on: 'taken',
        outcomes: LANDED,
        canTrigger: (_context, _actor, attack) => struckInMelee(attack),
        onTrigger: (context, actor, attack) => land(context, attack.attacker, actor),
      };
    });
  const base = trainingDummyEncounter(profile, seed, { healedAndRevived: true, reactions });
  return {
    ...base,
    onCombatStart: (context) => {
      base.onCombatStart?.(context);
      const player = context.combatants.find((actor) => actor.kind === 'player');
      const boss = context.combatant(PRIMARY_TARGET_ID);
      if (!player || !boss) throw new Error('a resistance fight needs the player and the boss');
      if (resistance > 0) {
        context.applyAura(player, { id: `resist:worn:${school}`, name: 'Worn resistance', durationMs: 0, resistanceBySchool: { [school]: resistance } }, player.id);
      }
      for (const hit of hits) {
        if (hit.onMeleeHit || hit.everySeconds === undefined) continue;
        const land = landHit(school, hit);
        const next = (ctx: SimulationContext) => {
          land(ctx, boss, player);
          ctx.schedule(seconds(hit.everySeconds!), createEvent(hit.name, EventPriority.Regeneration, next));
        };
        context.schedule(seconds(hit.firstAtSeconds ?? hit.everySeconds), createEvent(hit.name, EventPriority.Regeneration, next));
      }
    },
  };
}
