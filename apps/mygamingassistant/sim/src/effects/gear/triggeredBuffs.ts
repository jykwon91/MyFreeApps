/**
 * Gear that buffs its wearer when something happens: a spell cast, a hit taken, a melee attack.
 */
import type { AuraDefinition, CastReaction, Reaction } from '../../../vendor/simforever/src/engine';
import { flat, isWeaponUse, percent, seconds } from '../../../vendor/simforever/src/engine';
import { notAgainstTheBoss } from '../../config/defaultTarget';
import {
  CLASSIC_SERVER_ITEM_PPM,
  CLASSIC_SERVER_ITEM_RULE,
  FERALHEART_CHANCE,
  FERALHEART_RULE,
  FORCE_OF_WILL_CHANCE,
  FORCE_OF_WILL_COOLDOWN_MS,
  FORCE_OF_WILL_RULE,
} from '../../config/procRates';
import type { GearEffectRule } from '../../types/GearEffectRule';
import { ANY_OUTCOME, castPpmChance, effectId, internalCooldown, isSpellcast, LANDED, rolls, scheduleTicks, struckInMelee } from './gearRuntime';

function grantsOnSpellcast(id: string, chance: number, grant: CastReaction['onTrigger']): CastReaction {
  return { id, canTrigger: (context, _actor, cast) => isSpellcast(cast) && rolls(context, chance), onTrigger: grant };
}

/** "Your spellcasts have a 5% chance to energize you for 200 mana." */
const SPELLCAST_MANA: GearEffectRule = {
  id: 'spellcast-mana',
  pattern: /^Your spellcasts have a (\d+)% chance to energize you for (\d+) mana\.$/,
  build: (match, line) => {
    const id = effectId(line, 'spellcast-mana');
    return {
      castReactions: [
        grantsOnSpellcast(id, Number(match[1]) / 100, (context, actor) =>
          context.grantResource(actor, 'mana', Number(match[2]), { id, name: line.source }),
        ),
      ],
    };
  },
};

/** Insight: "Your spellcasts have a 35% chance to increase your Spirit by 100% for 10 sec. Can only occur once every 45 sec." */
const SPELLCAST_SPIRIT: GearEffectRule = {
  id: 'spellcast-spirit',
  pattern: /^Your spellcasts have a (\d+)% chance to increase your Spirit by (\d+)% for (\d+) sec\. Can only occur once every (\d+) sec\.$/,
  build: (match, line) => {
    const id = effectId(line, 'spellcast-spirit');
    const aura: AuraDefinition = {
      id,
      name: line.source,
      durationMs: seconds(Number(match[3])),
      statModifiers: [percent('spirit', Number(match[2]) / 100)],
    };
    const ready = internalCooldown(seconds(Number(match[4])));
    return {
      castReactions: [
        {
          id,
          canTrigger: (context, _actor, cast) => isSpellcast(cast) && rolls(context, Number(match[1]) / 100) && ready(context),
          onTrigger: (context, actor) => context.applyAura(actor, aura, actor.id),
        },
      ],
    };
  },
};

/**
 * Draconic Infused Emblem: "Chance on harmful spellcast to increase your spell damage and healing by
 * up to 35 for 10 sec. This spell damage increase is doubled against Dragonkin."
 */
const HARMFUL_SPELLCAST_POWER: GearEffectRule = {
  id: 'harmful-spellcast-power',
  pattern: /^Chance on harmful spellcast to increase your spell damage and healing by up to (\d+) for (\d+) sec\. This spell damage increase is doubled against Dragonkin\.$/,
  assumption: `${CLASSIC_SERVER_ITEM_RULE}, spread over the cast time; the ${notAgainstTheBoss('Dragonkin (doubled)')}`,
  build: (match, line) => {
    const id = effectId(line, 'harmful-spellcast-power');
    const power = Number(match[1]);
    const aura: AuraDefinition = {
      id,
      name: line.source,
      durationMs: seconds(Number(match[2])),
      statModifiers: [flat('spellPower', power), flat('healingPower', power)],
    };
    return {
      castReactions: [
        {
          id,
          canTrigger: (context, _actor, cast) =>
            isSpellcast(cast) &&
            !cast.ability.heals &&
            rolls(context, castPpmChance(cast, CLASSIC_SERVER_ITEM_PPM)),
          onTrigger: (context, actor) => context.applyAura(actor, aura, actor.id),
        },
      ],
    };
  },
};

/** The engine's ids for the heals Dormant Heart of the Mountain names. */
const DORMANT_HEART_HEALS: Readonly<Record<string, string>> = {
  'Greater Heal': 'greater_heal',
  'Healing Touch': 'healing_touch',
  'Healing Wave': 'healing_wave',
  'Holy Light': 'holy_light',
};

/**
 * Dormant Heart of the Mountain: "Your casts of Greater Heal, Healing Touch, Healing Wave, or Holy
 * Light in combat grant up to 40 increased healing and up to 13 increased damage for 15 sec."
 */
const HEAL_CAST_POWER: GearEffectRule = {
  id: 'heal-cast-power',
  pattern: /^Your casts of Greater Heal, Healing Touch, Healing Wave, or Holy Light in combat grant up to (\d+) increased healing and up to (\d+) increased damage for (\d+) sec\.$/,
  build: (match, line) => {
    const id = effectId(line, 'heal-cast-power');
    const aura: AuraDefinition = {
      id,
      name: line.source,
      durationMs: seconds(Number(match[3])),
      statModifiers: [flat('healingPower', Number(match[1])), flat('spellPower', Number(match[2]))],
    };
    return {
      castReactions: Object.values(DORMANT_HEART_HEALS).map((abilityId) => ({
        id: `${id}:${abilityId}`,
        abilityId,
        canTrigger: (_context, _actor, cast) => cast.final,
        onTrigger: (context, actor) => context.applyAura(actor, aura, actor.id),
      })),
    };
  },
};

/** Force of Will: "When struck in combat has a chance to reduce all damage taken by 51 for 10 sec." */
const STRUCK_DAMAGE_REDUCTION: GearEffectRule = {
  id: 'struck-damage-reduction',
  pattern: /^When struck in combat has a chance to reduce all damage taken by (\d+) for (\d+) sec\.$/,
  assumption: FORCE_OF_WILL_RULE,
  build: (match, line) => {
    const id = effectId(line, 'struck-damage-reduction');
    // Classic's flat "damage taken" modifier, added to the blow before armor as Gift of Arthas's is.
    const aura: AuraDefinition = { id, name: line.source, durationMs: seconds(Number(match[2])), flatDamageTaken: -Number(match[1]) };
    const ready = internalCooldown(FORCE_OF_WILL_COOLDOWN_MS);
    return {
      reactions: [
        {
          id,
          on: 'taken',
          outcomes: LANDED,
          canTrigger: (context, _actor, attack) => struckInMelee(attack) && rolls(context, FORCE_OF_WILL_CHANCE) && ready(context),
          onTrigger: (context, actor) => context.applyAura(actor, aura, actor.id),
        },
      ],
    };
  },
};

/** The Divine Protection shield (spell 27779) lasts 30 sec in the client. */
const STRUCK_SHIELD_DURATION_MS = seconds(30);

/**
 * Vestments of the Devout (4): "When struck in combat has a 2% chance of shielding the wearer in a
 * protective shield which will absorb 488 damage. Can only occur once every 60 sec."
 */
const STRUCK_SHIELD: GearEffectRule = {
  id: 'struck-shield',
  pattern: /^When struck in combat has a (\d+)% chance of shielding the wearer in a protective shield which will absorb (\d+) damage\. Can only occur once every (\d+) sec\.$/,
  build: (match, line) => {
    const id = effectId(line, 'struck-shield');
    const aura: AuraDefinition = { id, name: line.source, durationMs: STRUCK_SHIELD_DURATION_MS, absorb: () => Number(match[2]) };
    const ready = internalCooldown(seconds(Number(match[3])));
    return {
      reactions: [
        {
          id,
          on: 'taken',
          outcomes: LANDED,
          canTrigger: (context, _actor, attack) => struckInMelee(attack) && rolls(context, Number(match[1]) / 100) && ready(context),
          onTrigger: (context, actor) => context.applyAura(actor, aura, actor.id),
        },
      ],
    };
  },
};

/** Wildheart's Energy over time (spell 27783) ticks every second. */
const ENERGY_TICK_MS = 1000;

/**
 * Feralheart Raiment (4): "Chance on spellcast to restore 200 Mana, on melee attack to regenerate 20
 * Energy over 5 sec, and when struck by a melee attack to generate 10 Rage."
 */
const FERALHEART: GearEffectRule = {
  id: 'feralheart',
  pattern: /^Chance on spellcast to restore (\d+) Mana, on melee attack to regenerate (\d+) Energy over (\d+) sec, and when struck by a melee attack to generate (\d+) Rage\.$/,
  assumption: FERALHEART_RULE,
  build: (match, line) => {
    const id = effectId(line, 'feralheart');
    const source = { id, name: line.source };
    const ticks = Number(match[3]);
    const energyPerTick = Number(match[2]) / ticks;
    const onMelee: Reaction = {
      id: `${id}:energy`,
      on: 'dealt',
      outcomes: ANY_OUTCOME,
      canTrigger: (context, _actor, attack) => isWeaponUse(attack) && rolls(context, FERALHEART_CHANCE),
      onTrigger: (context, actor) =>
        scheduleTicks(context, line.source, ticks, ENERGY_TICK_MS, (ctx) => ctx.grantResource(actor, 'energy', energyPerTick, source)),
    };
    const onStruck: Reaction = {
      id: `${id}:rage`,
      on: 'taken',
      outcomes: LANDED,
      canTrigger: (context, _actor, attack) => struckInMelee(attack) && rolls(context, FERALHEART_CHANCE),
      onTrigger: (context, actor) => context.grantResource(actor, 'rage', Number(match[4]), source),
    };
    return {
      reactions: [onMelee, onStruck],
      castReactions: [
        grantsOnSpellcast(`${id}:mana`, FERALHEART_CHANCE, (context, actor) => context.grantResource(actor, 'mana', Number(match[1]), source)),
      ],
    };
  },
};

/** Wolfshead Helm: "You gain an additional 5 Rage from activating Enrage and an additional 5 Energy from activating Shifting Power." */
const WOLFSHEAD: GearEffectRule = {
  id: 'wolfshead',
  pattern: /^You gain an additional (\d+) Rage from activating Enrage and an additional (\d+) Energy from activating Shifting Power\.$/,
  build: (match, line) => {
    const id = effectId(line, 'wolfshead');
    const source = { id, name: line.source };
    return {
      castReactions: [
        { id: `${id}:enrage`, abilityId: 'enrage', onTrigger: (context, actor) => context.grantResource(actor, 'rage', Number(match[1]), source) },
        { id: `${id}:shifting-power`, abilityId: 'shifting_power', onTrigger: (context, actor) => context.grantResource(actor, 'energy', Number(match[2]), source) },
      ],
    };
  },
};

export const TRIGGERED_BUFF_RULES: readonly GearEffectRule[] = [
  SPELLCAST_MANA,
  SPELLCAST_SPIRIT,
  HARMFUL_SPELLCAST_POWER,
  HEAL_CAST_POWER,
  STRUCK_DAMAGE_REDUCTION,
  STRUCK_SHIELD,
  FERALHEART,
  WOLFSHEAD,
];
