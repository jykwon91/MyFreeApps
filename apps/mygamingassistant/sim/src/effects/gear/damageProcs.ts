/**
 * Damage gear deals on its own: on a hit, when struck, on a block.
 *
 * A rate the line states is used as stated. A line that states none takes its rate from
 * `config/procRates.ts`, and the rule carries that rate's assumption into every result.
 */
import type { AttackEvent, CastReaction, Combatant, DamageSchool, Reaction, SimulationContext } from '../../../vendor/simforever/src/engine';
import { applyHealing, isWeaponUse } from '../../../vendor/simforever/src/engine';
import { ppmChance, triggeringSpeedSeconds } from '../../../vendor/simforever/src/game/items/procs';
import { notAgainstTheBoss } from '../../config/defaultTarget';
import {
  CLASSIC_SERVER_ITEM_PPM,
  CLASSIC_SERVER_ITEM_RULE,
  LOBOTOMIZER_PPM,
  LOBOTOMIZER_RULE,
  WYRMTHALAK_PPM,
  WYRMTHALAK_RULE,
} from '../../config/procRates';
import type { GearEffectRule } from '../../types/GearEffectRule';
import type { WornLine } from '../../types/WornLine';
import { castPpmChance, effectId, isSpellcast, LANDED, procDamage, range, rolls, scheduleTicks, SCHOOLS, struckInMelee, weaponSlotOf } from './gearRuntime';

/** Which hits a chance-on-hit line reads. */
type HitSource = 'this-weapon' | 'melee-and-ranged' | 'melee-ranged-and-spells';

interface OnHitDamage {
  readonly id: string;
  readonly pattern: RegExp;
  readonly school: DamageSchool;
  readonly ppm: number;
  readonly assumption: string;
  readonly hits: HitSource;
  /** Damage over time after the hit: the total and the seconds it takes, from the match. */
  readonly overTime?: (match: RegExpMatchArray) => { readonly total: number; readonly seconds: number };
}

const TICK_SECONDS = 2;

function dealOnHit(context: SimulationContext, actor: Combatant, target: Combatant, rule: OnHitDamage, match: RegExpMatchArray, line: WornLine): void {
  const id = effectId(line, rule.id);
  const { min, max } = range(match[1]!);
  procDamage(context, actor, target, { id, name: line.source, school: rule.school, min, max });
  const overTime = rule.overTime?.(match);
  if (!overTime) return;
  const ticks = overTime.seconds / TICK_SECONDS;
  const perTick = Math.round(overTime.total / ticks);
  scheduleTicks(context, line.source, ticks, TICK_SECONDS * 1000, (ctx) => {
    if (target.isAlive) procDamage(ctx, actor, target, { id, name: line.source, school: rule.school, min: perTick, max: perTick, periodic: true });
  });
}

function hitCounts(rule: OnHitDamage, line: WornLine, attack: AttackEvent): boolean {
  if (rule.hits === 'this-weapon') return attack.weaponSlot !== undefined && attack.weaponSlot === weaponSlotOf(line.slot);
  return isWeaponUse(attack) || attack.weaponSlot === 'ranged';
}

function onHitDamage(rule: OnHitDamage): GearEffectRule {
  return {
    id: rule.id,
    pattern: rule.pattern,
    assumption: rule.assumption,
    build: (match, line) => {
      const reaction: Reaction = {
        id: effectId(line, rule.id),
        on: 'dealt',
        outcomes: LANDED,
        canTrigger: (context, actor, attack) => {
          if (!hitCounts(rule, line, attack)) return false;
          const speed = triggeringSpeedSeconds(actor, attack.weaponSlot);
          return speed !== undefined && rolls(context, ppmChance(speed, rule.ppm));
        },
        onTrigger: (context, actor, attack) => dealOnHit(context, actor, attack.defender, rule, match, line),
      };
      if (rule.hits !== 'melee-ranged-and-spells') return { reactions: [reaction] };
      // A harmful spell rolls once a cast, its rate spread over the cast time (or the global cooldown).
      const onSpell: CastReaction = {
        id: `${effectId(line, rule.id)}:spell`,
        canTrigger: (context, _actor, cast) =>
          isSpellcast(cast) && cast.target !== undefined && !cast.ability.heals && rolls(context, castPpmChance(cast, rule.ppm)),
        onTrigger: (context, actor, cast) => dealOnHit(context, actor, cast.target!, rule, match, line),
      };
      return { reactions: [reaction], castReactions: [onSpell] };
    },
  };
}

const CLASSIC_SERVER_RATE = { ppm: CLASSIC_SERVER_ITEM_PPM, assumption: CLASSIC_SERVER_ITEM_RULE };

function withCreatures(assumption: string, creatures: string): string {
  return `${assumption}; the ${notAgainstTheBoss(creatures)}`;
}

const ON_HIT: readonly OnHitDamage[] = [
  {
    id: 'stoneshatter',
    pattern: /^Shatter the target, dealing (\d+) Physical damage\. Deals 3 times as much damage to Earth Elementals, Golems, and Titan-forged\.$/,
    school: 'physical',
    hits: 'this-weapon',
    ...CLASSIC_SERVER_RATE,
    assumption: withCreatures(CLASSIC_SERVER_ITEM_RULE, 'Earth Elementals, Golems and Titan-forged (3 times as much)'),
  },
  {
    id: 'lobotomizer',
    pattern: /^Wounds the target for (\d+ to \d+) damage and increases the casting time of all spells by 25% for 30 sec\.$/,
    // Brain Damage, spell 1290950, is Shadow in the client.
    school: 'shadow',
    hits: 'this-weapon',
    ppm: LOBOTOMIZER_PPM,
    assumption: `${LOBOTOMIZER_RULE}; the slower casting does nothing, as the boss casts no spells`,
  },
  {
    id: 'flaming-cannonball',
    pattern: /^Fires a Flaming Cannonball at your target for (\d+ to \d+) Fire damage\.$/,
    school: 'fire',
    hits: 'this-weapon',
    ...CLASSIC_SERVER_RATE,
  },
  {
    id: 'shadow-shot',
    pattern: /^Fires a Shadow Shot at the target for (\d+ to \d+) Shadow damage\.$/,
    school: 'shadow',
    hits: 'this-weapon',
    ...CLASSIC_SERVER_RATE,
  },
  {
    id: 'lightcrest-smite',
    pattern: /^Smites a target for (\d+) Holy damage\. Deals 2 times as much damage to Undead\.$/,
    school: 'holy',
    hits: 'this-weapon',
    ...CLASSIC_SERVER_RATE,
    assumption: withCreatures(CLASSIC_SERVER_ITEM_RULE, 'Undead (2 times as much)'),
  },
  {
    id: 'volcanic-fireball',
    pattern: /^Hurls a fiery ball that causes (\d+ to \d+) Fire damage and an additional (\d+) damage over (\d+) sec\.$/,
    school: 'fire',
    hits: 'this-weapon',
    ...CLASSIC_SERVER_RATE,
    overTime: (match) => ({ total: Number(match[2]), seconds: Number(match[3]) }),
  },
  {
    id: 'flame-lash',
    pattern: /^Melee and Ranged attacks have a chance to deal (\d+ to \d+) Fire damage\. Deals 3 times as much damage to Orcs\.$/,
    school: 'fire',
    hits: 'melee-and-ranged',
    ppm: WYRMTHALAK_PPM,
    assumption: withCreatures(WYRMTHALAK_RULE, 'Orcs (3 times as much)'),
  },
  {
    id: 'ancient-power',
    pattern: /^Chance on hit to deal (\d+ to \d+) Arcane damage\. Deals 2 times as much damage to Naga and Satyrs\.$/,
    school: 'arcane',
    // Its aura (spell 1318159) procs on melee and ranged attacks and on harmful spells.
    hits: 'melee-ranged-and-spells',
    ...CLASSIC_SERVER_RATE,
    assumption: withCreatures(CLASSIC_SERVER_ITEM_RULE, 'Naga and Satyrs (2 times as much)'),
  },
];

/** "When struck in combat inflicts 3 Arcane damage to the attacker." */
const DAMAGE_SHIELD: GearEffectRule = {
  id: 'damage-shield',
  pattern: /^When struck in combat,? inflicts (\d+) (Physical|Holy|Fire|Nature|Frost|Shadow|Arcane) damage to the attacker\.$/,
  build: (match, line) => ({
    reactions: [
      {
        id: effectId(line, 'damage-shield'),
        on: 'taken',
        outcomes: LANDED,
        canTrigger: (_context, _actor, attack) => struckInMelee(attack),
        onTrigger: (context, actor, attack) => {
          const amount = Number(match[1]);
          procDamage(context, actor, attack.attacker, { id: effectId(line, 'damage-shield'), name: line.source, school: SCHOOLS[match[2]!]!, min: amount, max: amount });
        },
      },
    ],
  }),
};

/** A shield spike: "Deals 20 to 30 Physical damage every time you block." */
const BLOCK_DAMAGE: GearEffectRule = {
  id: 'block-damage',
  pattern: /^Deals (\d+ to \d+) Physical damage every time you block\.$/,
  build: (match, line) => ({
    reactions: [
      {
        id: effectId(line, 'block-damage'),
        on: 'taken',
        outcomes: ['block'],
        canTrigger: (_context, _actor, attack) => struckInMelee(attack),
        onTrigger: (context, actor, attack) =>
          procDamage(context, actor, attack.attacker, { id: effectId(line, 'block-damage'), name: line.source, school: 'physical', ...range(match[1]!) }),
      },
    ],
  }),
};

/** Skullflame Shield: "When struck in combat has a 2% chance of dealing 90 to 140 Fire damage to all targets around you." */
const STRUCK_NOVA: GearEffectRule = {
  id: 'struck-nova',
  pattern: /^When struck in combat has a (\d+)% chance of dealing (\d+ to \d+) (Physical|Holy|Fire|Nature|Frost|Shadow|Arcane) damage to all targets around you\.$/,
  build: (match, line) => ({
    reactions: [
      {
        id: effectId(line, 'struck-nova'),
        on: 'taken',
        outcomes: LANDED,
        canTrigger: (context, _actor, attack) => struckInMelee(attack) && rolls(context, Number(match[1]) / 100),
        onTrigger: (context, actor) => {
          for (const enemy of context.enemiesOf(actor)) {
            procDamage(context, actor, enemy, { id: effectId(line, 'struck-nova'), name: line.source, school: SCHOOLS[match[3]!]!, ...range(match[2]!) });
          }
        },
      },
    ],
  }),
};

function drain(context: SimulationContext, actor: Combatant, target: Combatant, line: WornLine, ruleId: string, amount: number, periodic: boolean): void {
  const id = effectId(line, ruleId);
  const dealt = procDamage(context, actor, target, { id, name: line.source, school: 'shadow', min: amount, max: amount, periodic });
  if (dealt > 0) applyHealing(context, { source: actor, target: actor, abilityId: id, abilityName: line.source, baseAmount: dealt, canCrit: false });
}

/** Skullflame Shield: "When struck in melee combat, has a 3% chance of stealing 270 life from target enemy." */
const STRUCK_DRAIN: GearEffectRule = {
  id: 'struck-drain',
  pattern: /^When struck in melee combat, has a (\d+)% chance of stealing (\d+) life from target enemy\.$/,
  build: (match, line) => ({
    reactions: [
      {
        id: effectId(line, 'struck-drain'),
        on: 'taken',
        outcomes: LANDED,
        canTrigger: (context, _actor, attack) => struckInMelee(attack) && rolls(context, Number(match[1]) / 100),
        onTrigger: (context, actor, attack) => drain(context, actor, attack.attacker, line, 'struck-drain', Number(match[2]), false),
      },
    ],
  }),
};

/** Demon Forged Breastplate: "When struck has a 3% chance of stealing 240 life from the attacker over 4 sec." */
const STRUCK_DRAIN_OVER_TIME: GearEffectRule = {
  id: 'struck-drain-over-time',
  pattern: /^When struck has a (\d+)% chance of stealing (\d+) life from the attacker over (\d+) sec\.$/,
  build: (match, line) => ({
    reactions: [
      {
        id: effectId(line, 'struck-drain-over-time'),
        on: 'taken',
        outcomes: LANDED,
        canTrigger: (context, _actor, attack) => struckInMelee(attack) && rolls(context, Number(match[1]) / 100),
        onTrigger: (context, actor, attack) => {
          // Drain Life (spell 16608) ticks every second.
          const seconds = Number(match[3]);
          const perTick = Number(match[2]) / seconds;
          scheduleTicks(context, line.source, seconds, 1000, (ctx) => {
            if (actor.isAlive && attack.attacker.isAlive) drain(ctx, actor, attack.attacker, line, 'struck-drain-over-time', perTick, true);
          });
        },
      },
    ],
  }),
};

export const DAMAGE_PROC_RULES: readonly GearEffectRule[] = [
  ...ON_HIT.map(onHitDamage),
  DAMAGE_SHIELD,
  BLOCK_DAMAGE,
  STRUCK_NOVA,
  STRUCK_DRAIN,
  STRUCK_DRAIN_OVER_TIME,
];
