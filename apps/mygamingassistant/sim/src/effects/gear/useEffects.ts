/**
 * Use effects, used on their cooldown: a buff at the pull and every time it is ready again; a
 * restore the first moment all of it would land (the pool is that far from full).
 */
import type { AbilityModifier, AuraDefinition, Combatant, StatModifierSpec } from '../../../vendor/simforever/src/engine';
import { ALL_ABILITIES, flat, seconds } from '../../../vendor/simforever/src/engine';
import { conversionsFor } from '../../../vendor/simforever/src/game/character/conversions';
import { notAgainstTheBoss, notInTheBossZone } from '../../config/defaultTarget';
import type { GearEffectRule } from '../../types/GearEffectRule';
import type { Wearer } from '../../types/Wearer';
import type { WornLine } from '../../types/WornLine';
import { effectId, minutes, scheduleTicks, useOnCooldown } from './gearRuntime';

/** "(5 Min Cooldown)", "(1 hr cooldown)", "(30 min cooldown)" at the end of a Use line. */
const COOLDOWN = String.raw`\((\d+) (Min|min|hr) [Cc]ooldown\)`;

function cooldownMs(amount: string, unit: string): number {
  return unit === 'hr' ? minutes(Number(amount) * 60) : minutes(Number(amount));
}

function manaDeficit(actor: Combatant): number {
  return actor.resources.get('mana')?.deficit ?? 0;
}

/** A Use that puts a buff on the wearer, at the pull and on every cooldown. */
function buffUse(options: {
  readonly id: string;
  readonly pattern: RegExp;
  readonly assumption?: string;
  /** The buff, from the match; `actor` for a buff that reads what the wearer can cast. */
  readonly aura: (match: RegExpMatchArray, id: string, name: string, actor: Combatant) => AuraDefinition;
  readonly cooldown: (match: RegExpMatchArray) => number;
}): GearEffectRule {
  return {
    id: options.id,
    pattern: options.pattern,
    ...(options.assumption ? { assumption: options.assumption } : {}),
    build: (match, line) => {
      const id = effectId(line, options.id);
      return {
        openingAuras: [
          useOnCooldown({
            id: `${id}:use`,
            name: line.source,
            cooldownMs: options.cooldown(match),
            use: (context, actor) => context.applyAura(actor, options.aura(match, id, line.source, actor), actor.id),
          }),
        ],
      };
    },
  };
}

function statBuff(id: string, name: string, durationSeconds: string, statModifiers: readonly StatModifierSpec[]): AuraDefinition {
  return { id, name, durationMs: seconds(Number(durationSeconds)), statModifiers };
}

/** A buff that raises maximum health, and the health with it, for its duration. */
function healthBuff(id: string, name: string, durationMs: number, extra: number, statModifiers: readonly StatModifierSpec[] = []): AuraDefinition {
  return {
    id,
    name,
    durationMs,
    statModifiers,
    onApply: (context, aura) => {
      const actor = context.combatant(aura.targetId);
      if (!actor) return;
      actor.health.setMaximum(actor.health.maximum + extra);
      actor.health.gain(extra);
    },
    onExpire: (context, aura) => {
      const actor = context.combatant(aura.targetId);
      if (actor) actor.health.setMaximum(actor.health.maximum - extra);
    },
  };
}

const SECOND_WIND: GearEffectRule = {
  id: 'mana-over-time-use',
  pattern: new RegExp(String.raw`^Restores (\d+) Mana every 1 sec for (\d+) sec\. This effect is doubled in Mountainous areas\. ${COOLDOWN}$`),
  assumption: notInTheBossZone('Mountainous areas (doubled)'),
  build: (match, line) => {
    const id = effectId(line, 'mana-over-time-use');
    const perSecond = Number(match[1]);
    const ticks = Number(match[2]);
    return {
      openingAuras: [
        useOnCooldown({
          id: `${id}:use`,
          name: line.source,
          cooldownMs: cooldownMs(match[3]!, match[4]!),
          worthUsing: (actor) => manaDeficit(actor) >= perSecond * ticks,
          use: (context, actor) =>
            scheduleTicks(context, line.source, ticks, seconds(1), (ctx) =>
              ctx.grantResource(actor, 'mana', perSecond, { id, name: line.source }),
            ),
        }),
      ],
    };
  },
};

const MANA_USE: GearEffectRule = {
  id: 'mana-use',
  pattern: new RegExp(String.raw`^Restores (\d+) to (\d+) [Mm]ana\.( This effect is doubled in Wasteland and Haunted areas\.)? ${COOLDOWN}$`),
  build: (match, line) => {
    const id = effectId(line, 'mana-use');
    const [min, max] = [Number(match[1]), Number(match[2])];
    return {
      openingAuras: [
        useOnCooldown({
          id: `${id}:use`,
          name: line.source,
          cooldownMs: cooldownMs(match[4]!, match[5]!),
          worthUsing: (actor) => manaDeficit(actor) >= max,
          use: (context, actor) => context.grantResource(actor, 'mana', context.rng.nextInt(min, max), { id, name: line.source }),
        }),
      ],
    };
  },
};

/** Sanctified Orb's doubling is a zone bonus; the rule's assumption names it only for lines that have it. */
const MANA_USE_IN_ZONE: GearEffectRule = {
  ...MANA_USE,
  id: 'mana-use-zone',
  pattern: new RegExp(String.raw`^Restores (\d+) to (\d+) [Mm]ana\.( This effect is doubled in Wasteland and Haunted areas\.) ${COOLDOWN}$`),
  assumption: notInTheBossZone('Wasteland and Haunted areas (doubled)'),
};

const RECOMBOBULATOR: GearEffectRule = {
  id: 'recombobulator',
  pattern: new RegExp(String.raw`^Dispels Polymorph effects on a friendly target\. Also restores (\d+) to (\d+) Health and (\d+) to (\d+) Mana\. ${COOLDOWN}$`),
  build: (match, line) => {
    const id = effectId(line, 'recombobulator');
    const [healthMin, healthMax, manaMin, manaMax] = [1, 2, 3, 4].map((group) => Number(match[group]));
    return {
      openingAuras: [
        useOnCooldown({
          id: `${id}:use`,
          name: line.source,
          cooldownMs: cooldownMs(match[5]!, match[6]!),
          // A restore the wearer gets only part of is held back: used when either pool has room for all of it.
          worthUsing: (actor) => actor.health.deficit >= healthMax! || manaDeficit(actor) >= manaMax!,
          use: (context, actor) => {
            actor.health.gain(context.rng.nextInt(healthMin!, healthMax!));
            context.grantResource(actor, 'mana', context.rng.nextInt(manaMin!, manaMax!), { id, name: line.source });
          },
        }),
      ],
    };
  },
};

const BURST_OF_KNOWLEDGE = buffUse({
  id: 'mana-cost-use',
  pattern: new RegExp(String.raw`^Reduces the Mana cost of all spells by (\d+) for (\d+) sec\. ${COOLDOWN}$`),
  cooldown: (match) => cooldownMs(match[3]!, match[4]!),
  aura: (match, id, name) => ({
    id,
    name,
    durationMs: seconds(Number(match[2])),
    castModifier: { abilityIds: [ALL_ABILITIES], requiresResource: 'mana', costReduction: Number(match[1]) },
  }),
});

const BLACKHANDS_BREADTH = buffUse({
  id: 'mark-crit-use',
  pattern: new RegExp(String.raw`^Marks your target, increasing your Critical Strike chance against them by (\d+)% for (\d+) sec\. This effect is doubled against Orcs and Ogres\. ${COOLDOWN}$`),
  // The boss is the only target the mark matters on, so it is the wearer's crit while it lasts.
  assumption: notAgainstTheBoss('Orcs and Ogres (doubled)'),
  cooldown: (match) => cooldownMs(match[3]!, match[4]!),
  aura: (match, id, name) => statBuff(id, name, match[2]!, [flat('critChance', Number(match[1]))]),
});

const WEAKNESS_ANALYZER: GearEffectRule = {
  id: 'crit-until-crit-use',
  pattern: new RegExp(String.raw`^Increases your critical strike chance with all spells and attacks by (\d+)% for (\d+) sec or until you deal a non-periodic critical effect\. ${COOLDOWN}$`),
  build: (match, line) => {
    const id = effectId(line, 'crit-until-crit-use');
    const crit = Number(match[1]);
    const aura = statBuff(id, line.source, match[2]!, [flat('critChance', crit), flat('spellCritChance', crit)]);
    return {
      openingAuras: [
        useOnCooldown({
          id: `${id}:use`,
          name: line.source,
          cooldownMs: cooldownMs(match[3]!, match[4]!),
          use: (context, actor) => context.applyAura(actor, aura, actor.id),
        }),
      ],
      // A `dealt` reaction is a direct blow or spell; a tick of damage over time reaches `periodicDealt`.
      reactions: [
        {
          id: `${id}:spent`,
          on: 'dealt',
          outcomes: ['crit'],
          canTrigger: (_context, actor) => actor.auras.has(id),
          onTrigger: (context, actor) => actor.auras.remove(context, id),
        },
      ],
    };
  },
};

function spellHitModifiers(actor: Combatant, hit: number): Readonly<Record<string, AbilityModifier>> {
  return Object.fromEntries(
    actor.abilities.all.filter((ability) => ability.attackTable === 'spell').map((ability) => [ability.id, { hitBonus: hit }]),
  );
}

const EYE_OF_THE_BEAST = buffUse({
  id: 'spell-hit-use',
  pattern: new RegExp(String.raw`^Increases your Spell Hit chance by (\d+)% for (\d+) sec\. ${COOLDOWN}$`),
  cooldown: (match) => cooldownMs(match[3]!, match[4]!),
  aura: (match, id, name, actor) => ({
    id,
    name,
    durationMs: seconds(Number(match[2])),
    abilityModifiers: spellHitModifiers(actor, Number(match[1])),
  }),
});

const ARMOR_USE = buffUse({
  id: 'armor-use',
  pattern: new RegExp(String.raw`^Increases armor by (\d+) for (\d+) sec\. ${COOLDOWN}$`),
  cooldown: (match) => cooldownMs(match[3]!, match[4]!),
  aura: (match, id, name) => statBuff(id, name, match[2]!, [flat('armor', Number(match[1]))]),
});

const ATTACK_POWER_USE = buffUse({
  id: 'attack-power-use',
  pattern: new RegExp(String.raw`^Increases Attack Power by (\d+) for (\d+) sec\. This effect is doubled in Volcanic areas\. ${COOLDOWN}$`),
  assumption: notInTheBossZone('Volcanic areas (doubled)'),
  cooldown: (match) => cooldownMs(match[3]!, match[4]!),
  aura: (match, id, name) => statBuff(id, name, match[2]!, [flat('attackPower', Number(match[1]))]),
});

const MAX_HEALTH_USE = buffUse({
  id: 'max-health-use',
  pattern: new RegExp(String.raw`^Increases maximum health by (\d+) for (\d+) sec\. This effect is doubled in Strongholds and Cities\. ${COOLDOWN}$`),
  assumption: notInTheBossZone('Strongholds and Cities (doubled)'),
  cooldown: (match) => cooldownMs(match[3]!, match[4]!),
  aura: (match, id, name) => healthBuff(id, name, seconds(Number(match[2])), Number(match[1])),
});

/** The Admiral's Hat buff (spell 12022) lasts 10 min in the client: longer than any simulated fight. */
const ADMIRALS_HAT_DURATION_MS = minutes(10);

/** Stamina raises health only when the pools are sized, so the buff raises the health itself. */
function staminaBuff(line: WornLine, stamina: number, wearer: Wearer): AuraDefinition {
  const extra = stamina * conversionsFor(wearer.characterClass, wearer.style).hitPointsPerStamina;
  return healthBuff(effectId(line, 'party-stamina-use'), line.source, ADMIRALS_HAT_DURATION_MS, extra, [flat('stamina', stamina)]);
}

const ADMIRALS_HAT: GearEffectRule = {
  id: 'party-stamina-use',
  pattern: new RegExp(String.raw`^Gives (\d+) additional stamina to party members within \d+ yards\. ${COOLDOWN}$`),
  assumption: 'used before the pull: its 10 min buff (spell 12022) lasts the whole fight; the party\'s share is not simulated',
  build: (match, line, wearer) => ({ openingAuras: [staminaBuff(line, Number(match[1]), wearer)] }),
};

const FORCE_FIELD: GearEffectRule = {
  id: 'force-field-use',
  pattern: new RegExp(String.raw`^A shield of force protects you from the next (\d+) damage done over the next (\d+) min\. WARNING: Force Field may overload when struck temporarily removing the wearer from this dimension\. ${COOLDOWN}$`),
  assumption: 'assumed: the force field never overloads (no source states how often it does)',
  build: (match, line) => {
    const id = effectId(line, 'force-field-use');
    const shield: AuraDefinition = { id, name: line.source, durationMs: minutes(Number(match[2])), absorb: () => Number(match[1]) };
    return {
      openingAuras: [
        useOnCooldown({
          id: `${id}:use`,
          name: line.source,
          cooldownMs: cooldownMs(match[3]!, match[4]!),
          use: (context, actor) => context.applyAura(actor, shield, actor.id),
        }),
      ],
    };
  },
};

export const USE_EFFECT_RULES: readonly GearEffectRule[] = [
  SECOND_WIND,
  MANA_USE_IN_ZONE,
  MANA_USE,
  RECOMBOBULATOR,
  BURST_OF_KNOWLEDGE,
  BLACKHANDS_BREADTH,
  WEAKNESS_ANALYZER,
  EYE_OF_THE_BEAST,
  ARMOR_USE,
  ATTACK_POWER_USE,
  MAX_HEALTH_USE,
  ADMIRALS_HAT,
  FORCE_FIELD,
];
