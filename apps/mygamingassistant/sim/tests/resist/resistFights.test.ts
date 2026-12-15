/** The resistance fights: worn resistance read from gear, and the school's boss spells landing on the member. */
import { describe, expect, it } from 'vitest';
import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { PRESETS_BY_ID } from '../../vendor/simforever/src/profiles/presets';
import { irrelevantRuleFor } from '../../src/effects/irrelevantRuleFor';
import { RESIST_FIGHTS } from '../../src/config/resistFights';
import { wornResistance } from '../../src/resist/wornResistances';
import { resistCandidates } from '../../src/resist/resistCandidates';
import { schoolOf } from '../../src/resist/resistFightKind';
import type { Candidate } from '../../src/types/planner/Candidate';
import { sampleFight } from '../../src/runner/sampleFight';

// Client enchants as the engine numbers them (800,000 + the client's id).
const FIRE_CLOAK_30 = 807564;
const FIRE_SHOULDERS_25 = 807563;
const FIRE_HEAD_20 = 801505;
const ALL_CLOAK_5 = 801888;
const FROST_HEAD_10 = 802682;

function preset(id: string, iterations = 10): CharacterProfile {
  const profile = PRESETS_BY_ID.get(id)!.build();
  return { ...profile, simulation: { ...profile.simulation, iterations } };
}

function enchanted(profile: CharacterProfile, enchants: Partial<Record<EquipmentSlot, number>>): CharacterProfile {
  const equipment = { ...profile.equipment };
  for (const [slot, enchantId] of Object.entries(enchants) as [EquipmentSlot, number][]) {
    const worn = equipment[slot];
    if (!worn) throw new Error(`the preset wears nothing in ${slot}`);
    equipment[slot] = { ...worn, enchantId };
  }
  return { ...profile, equipment };
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

describe('wornResistance', () => {
  const bare = enchanted(preset('two_hand_arms'), { cloak: 0, head: 0, shoulders: 0 });

  it('adds a school enchant to that school only', () => {
    const fire = enchanted(bare, { cloak: FIRE_CLOAK_30 });
    expect(wornResistance(fire, 'fire') - wornResistance(bare, 'fire')).toBe(30);
    expect(wornResistance(fire, 'frost')).toBe(wornResistance(bare, 'frost'));
  });

  it('counts All Resistances for every school', () => {
    const all = enchanted(bare, { cloak: ALL_CLOAK_5 });
    for (const school of ['fire', 'nature', 'frost'] as const) {
      expect(wornResistance(all, school) - wornResistance(bare, school)).toBe(5);
    }
  });
});

describe('resistCandidates', () => {
  const enchant = (enchantId: number, slot: EquipmentSlot = 'cloak'): Candidate =>
    ({ kind: 'enchant', slot, spell: enchantId, enchantId, name: `enchant ${enchantId}`, crafters: ['made-up'] });

  it('gives each school only the changes that raise its resistance', () => {
    const profile = enchanted(preset('two_hand_arms'), { cloak: 0, head: 0 });
    const fire = enchant(FIRE_CLOAK_30);
    const all = enchant(ALL_CLOAK_5);
    const frost = enchant(FROST_HEAD_10, 'head');

    const bySchool = Object.fromEntries(
      resistCandidates(profile, [fire, all, frost]).map(({ school, candidates }) => [school, candidates]),
    );

    expect(bySchool.fire).toEqual([fire, all]);
    expect(bySchool.nature).toEqual([all]);
    expect(bySchool.frost).toEqual([all, frost]);
  });

  it('leaves out a change that swaps for less resistance, and a school with nothing to try', () => {
    const profile = enchanted(preset('two_hand_arms'), { cloak: FIRE_CLOAK_30 });
    const schools = resistCandidates(profile, [enchant(ALL_CLOAK_5)]);
    expect(schools.map((entry) => entry.school)).toEqual(['nature', 'frost']);
    expect(resistCandidates(profile, [])).toEqual([]);
  });
});

describe('resistance fights', () => {
  it('has a cited source and cadence for every boss spell', () => {
    for (const fight of RESIST_FIGHTS) {
      for (const hit of fight.hits) {
        expect(hit.source).toMatch(/Forever client spell \d+/);
        expect(hit.cadence.length).toBeGreaterThan(0);
        expect(hit.everySeconds !== undefined || hit.onMeleeHit === true).toBe(true);
        expect(hit.min).toBeLessThanOrEqual(hit.max);
        expect(['everyone', 'tank']).toContain(hit.who);
      }
    }
  });

  it('runs the schools the website type names, once each', () => {
    expect(RESIST_FIGHTS.map((fight) => fight.school)).toEqual(['fire', 'nature', 'frost']);
  });

  it('names a fight kind for each school', () => {
    expect(schoolOf('resist_fire')).toBe('fire');
    expect(schoolOf('target')).toBeNull();
    expect(schoolOf('tank')).toBeNull();
  });

  it('keeps resistance lines out of the PvE fights only', () => {
    expect(irrelevantRuleFor('+10 Fire Resistance', 'warrior')?.id).toBe('wearer-resistance');
  });

  it('hits a member the boss never swings at with its spells', () => {
    const profile = preset('two_hand_arms');
    expect(mean(sampleFight(profile, 'target', 0, 10).damageTaken)).toBe(0);
    expect(mean(sampleFight(profile, 'resist_frost', 0, 10).damageTaken)).toBeGreaterThan(0);
  });

  it('takes less frost damage with more frost resistance', () => {
    const profile = enchanted(preset('two_hand_arms'), { head: 0, cloak: 0 });
    const resisted = enchanted(profile, { head: FROST_HEAD_10, cloak: ALL_CLOAK_5 });

    const taken = mean(sampleFight(profile, 'resist_frost', 0, 10).damageTaken);
    const less = mean(sampleFight(resisted, 'resist_frost', 0, 10).damageTaken);

    // 15 more resistance against 567: about 2.6% less on average.
    expect(less / taken).toBeGreaterThan(0.95);
    expect(less / taken).toBeLessThan(0.99);
  });

  it('adds Elemental Fire to a tank, which fire resistance takes down', () => {
    const tank = enchanted(preset('prot_warr'), { head: 0, cloak: 0, shoulders: 0 });
    const resisted = enchanted(tank, { head: FIRE_HEAD_20, cloak: FIRE_CLOAK_30, shoulders: FIRE_SHOULDERS_25 });

    const melee = sampleFight(tank, 'target', 0, 100);
    const fire = sampleFight(tank, 'resist_fire', 0, 100);
    const less = sampleFight(resisted, 'resist_fire', 0, 100);

    expect(mean(fire.damageTaken)).toBeGreaterThan(mean(melee.damageTaken) * 1.5);
    expect(mean(fire.deaths)).toBeGreaterThan(mean(melee.deaths));
    expect(mean(less.damageTaken)).toBeLessThan(mean(fire.damageTaken));
    expect(mean(less.deaths)).toBeLessThan(mean(fire.deaths));
  });

  it('reproduces a resistance fight from its seed', () => {
    const profile = preset('prot_warr');
    expect(sampleFight(profile, 'resist_fire', 0, 3)).toEqual(sampleFight(profile, 'resist_fire', 0, 3));
  });
});
