/**
 * Gear that is always on: health regeneration, changes to named class abilities, bonuses only some
 * targets or zones qualify for, and the boot enchant a Hunter's melee weave runs on.
 */
import type { AbilityModifier, AuraDefinition, CastModifier } from '../../../vendor/simforever/src/engine';
import { seconds } from '../../../vendor/simforever/src/engine';
import { notAgainstTheBoss, notInTheBossZone } from '../../config/defaultTarget';
import type { GearEffectRule } from '../../types/GearEffectRule';
import { effectId, every } from './gearRuntime';

/** Item health regeneration is "per 5 sec", and it runs in combat. */
const HEALTH_REGEN_INTERVAL_MS = seconds(5);

function healthRegen(id: string, pattern: RegExp): GearEffectRule {
  return {
    id,
    pattern,
    build: (match, line) => ({
      openingAuras: [
        {
          id: effectId(line, id),
          name: line.source,
          durationMs: 0,
          onApply: (context, aura) => {
            const actor = context.combatant(aura.targetId);
            if (!actor) return;
            // Restored straight to the pool: the wearer's own regeneration is not healing done.
            every(context, line.source, HEALTH_REGEN_INTERVAL_MS, () => {
              if (actor.isAlive) actor.health.gain(Number(match[1]));
            });
          },
        },
      ],
    }),
  };
}

/** A standing aura for the fight. */
function standing(id: string, fields: Omit<AuraDefinition, 'id' | 'name' | 'durationMs'>): GearEffectRule['build'] {
  return (_match, line) => ({ openingAuras: [{ id: effectId(line, id), name: line.source, durationMs: 0, ...fields }] });
}

function abilityChange(id: string, pattern: RegExp, modifiers: (match: RegExpMatchArray) => Readonly<Record<string, AbilityModifier>>): GearEffectRule {
  return {
    id,
    pattern,
    build: (match, line, wearer) => standing(id, { abilityModifiers: modifiers(match) })(match, line, wearer),
  };
}

function costChange(id: string, pattern: RegExp, modifier: (match: RegExpMatchArray) => CastModifier): GearEffectRule {
  return {
    id,
    pattern,
    build: (match, line, wearer) => standing(id, { castModifier: modifier(match) })(match, line, wearer),
  };
}

const each = (abilityIds: readonly string[], modifier: AbilityModifier) =>
  Object.fromEntries(abilityIds.map((abilityId) => [abilityId, modifier]));

/** A line that does nothing against the simulated boss: modelled as nothing, with the reason as its assumption. */
function doesNotApply(id: string, pattern: RegExp, assumption: (match: RegExpMatchArray) => string): GearEffectRule {
  return { id, pattern, assumption, build: () => ({}) };
}

const CLASS_ABILITY_RULES: readonly GearEffectRule[] = [
  abilityChange('shock-damage', /^Increases the damage of your Shock spells by (\d+)%\.$/, (match) =>
    each(['earth_shock', 'flame_shock', 'frost_shock'], { damageMultiplier: 1 + Number(match[1]) / 100 }),
  ),
  abilityChange('judgement-damage', /^Increases the damage of your Judgement ability by (\d+)%\.$/, (match) =>
    each(['judgement'], { damageMultiplier: 1 + Number(match[1]) / 100 }),
  ),
  abilityChange('flash-of-light-crit', /^Increases the critical strike chance of your Flash of Light by (\d+)%\.$/, (match) =>
    each(['flash_of_light'], { healingCritBonus: Number(match[1]) }),
  ),
  costChange('claw-rake-cost', /^Reduces the energy cost of Claw and Rake by (\d+)\.$/, (match) => ({
    abilityIds: ['claw', 'rake'],
    costReduction: Number(match[1]),
  })),
  // Shifting Power's cost "is reduced by effects that reduce the cost of Shapeshifting"; forms are taken before the pull.
  costChange('shapeshift-cost', /^Reduces the mana cost of shapeshifting spells by (\d+)\.$/, (match) => ({
    abilityIds: ['shifting_power'],
    costReduction: Number(match[1]),
  })),
  costChange('flame-shock-lightning-bolt-cost', /^Reduces the mana cost of Flame Shock and Lightning Bolt by (\d+) Mana\.$/, (match) => ({
    abilityIds: ['flame_shock', 'lightning_bolt'],
    costReduction: Number(match[1]),
  })),
];

const CONDITIONAL_RULES: readonly GearEffectRule[] = [
  doesNotApply('attack-power-vs-creature', /^\+\d+ Attack Power Vs (Undead|Elementals|Demons|Beasts|Dragonkin|Giants)$/, (match) =>
    notAgainstTheBoss(match[1]!),
  ),
  doesNotApply('spell-damage-vs-creature-stat', /^\+\d+ Spell Damage Vs (Undead|Elementals|Demons|Beasts|Dragonkin|Giants)$/, (match) =>
    notAgainstTheBoss(match[1]!),
  ),
  doesNotApply('spell-damage-vs-creature', /^Grants an additional \d+ spell damage against (Undead|Elementals|Demons|Beasts|Dragonkin|Giants)\.$/, (match) =>
    notAgainstTheBoss(match[1]!),
  ),
  doesNotApply(
    'magic-damage-vs-creature',
    /^Increases damage done to (Undead|Demons) by magical spells and effects by up to \d+\.(?: Allows the acquisition of Scourgestones on behalf of the Argent Dawn\.)?$/,
    (match) => `${notAgainstTheBoss(match[1]!)}; Scourgestones are loot, not combat`,
  ),
  doesNotApply('mana-regen-in-zone', /^Restores \d+ Mana per 5 sec in (\w+) areas\.$/, (match) => notInTheBossZone(`${match[1]} areas`)),
  doesNotApply('more-in-zone', /^This effect is (?:doubled|tripled) in ([\w ]+) areas\.$/, (match) => notInTheBossZone(`${match[1]} areas`)),
  doesNotApply(
    'additional-in-zone',
    /^In an? ([\w ]+?)(?: areas?)?, .+\.$/,
    (match) => notInTheBossZone(`${match[1]} areas`),
  ),
];

/** The Hunter's melee weave reads its boots' 8% run speed (the engine's `hasMinorSpeed`); nobody else moves. */
const WEAVE_RUN_SPEED: GearEffectRule = {
  id: 'weave-run-speed',
  pattern: /^Increases movement speed by 8%\.$/,
  appliesTo: (line) => line.origin === 'enchant' && line.slot === 'feet',
  build: () => ({}),
};

export const STANDING_EFFECT_RULES: readonly GearEffectRule[] = [
  healthRegen('health-regen', /^\+(\d+) Health Regeneration$/),
  healthRegen('health-per-5', /^Restores (\d+) health per 5 sec\.$/),
  ...CLASS_ABILITY_RULES,
  ...CONDITIONAL_RULES,
  WEAVE_RUN_SPEED,
];
