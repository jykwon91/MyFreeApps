import { describe, expect, it } from 'vitest';
import type { TelemetryEvent } from '../vendor/simforever/src/engine';
import { weaponsForEquipment } from '../vendor/simforever/src/game/items/equipment';
import { CLIENT_ENCHANT_ID_BASE, CLIENT_ENCHANT_LIST, ITEMS_BY_ID, ITEM_SETS } from '../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../vendor/simforever/src/profiles/CharacterProfile';
import { PRESETS_BY_ID } from '../vendor/simforever/src/profiles/presets';
import { runCheckedBatch } from '../src';
import { CLASSIC_SERVER_ITEM_RULE, WYRMTHALAK_RULE } from '../src/config/procRates';
import { GEAR_EFFECT_RULES } from '../src/effects/gearEffectRules';
import { gearEffectRuleFor } from '../src/effects/gearEffectRuleFor';
import { irrelevantRuleFor } from '../src/effects/irrelevantRuleFor';

const STONESHATTER = 18388;
const SKULLFLAME_SHIELD = 1168;
const NAGLERING = 11669;
const HEART_OF_WYRMTHALAK = 22321;
const ADMIRALS_HAT = 10030;
const BURST_OF_KNOWLEDGE = 11832;
const WOLFSHEAD_HELM = 8345;
const DARKMANTLE_BRACERS = 226830;
const TOTEM_OF_RAGE = 22395;
const THORIUM_SPIKE = CLIENT_ENCHANT_ID_BASE + 1704;
const INSIGHT = CLIENT_ENCHANT_ID_BASE + 8216;

const everyLine = [
  ...[...ITEMS_BY_ID.values()].flatMap((item) => item.unmodelled),
  ...CLIENT_ENCHANT_LIST.flatMap((enchant) => enchant.unmodelled),
  ...[...ITEM_SETS.values()].flatMap((set) => set.bonuses.flatMap((bonus) => bonus.unmodelled)),
].map((effect) => effect.text);

function wearing(presetId: string, equipment: CharacterProfile['equipment'], iterations = 4): CharacterProfile {
  const profile = PRESETS_BY_ID.get(presetId)!.build();
  return {
    ...profile,
    equipment: { ...profile.equipment, ...equipment },
    simulation: { ...profile.simulation, seed: 7, iterations },
  };
}

const damageFrom = (profile: CharacterProfile, name: string) =>
  runCheckedBatch(profile).result.abilities.find((ability) => ability.abilityName === name)?.damage ?? 0;

const aurasApplied = (timeline: readonly TelemetryEvent[], auraId: string) =>
  timeline.filter((event) => event.type === 'aura_applied' && event.auraId === auraId);

describe('gear effect rules', () => {
  it('has no rule that matches nothing in the data', () => {
    const unused = GEAR_EFFECT_RULES.filter((rule) => !everyLine.some((text) => rule.pattern.test(text)));
    expect(unused.map((rule) => rule.id)).toEqual([]);
  });

  it('models a line an irrelevance rule covers only for the classes that rule excepts', () => {
    const both = everyLine.filter((text) => {
      const irrelevant = irrelevantRuleFor(text);
      return irrelevant && !irrelevant.exceptFor && gearEffectRuleFor({ slot: 'feet', origin: 'enchant', source: '', kind: '', text });
    });
    expect([...new Set(both)]).toEqual([]);
  });
});

describe('damage procs', () => {
  it('fires a chance-on-hit ranged weapon on its own shots, at the assumed rate the result names', () => {
    const profile = wearing('lw_ranged', { ranged: { itemId: STONESHATTER } });
    expect(damageFrom(profile, 'Stoneshatter')).toBeGreaterThan(0);
    expect(runCheckedBatch(profile).assumed).toContainEqual(
      expect.objectContaining({ source: 'Stoneshatter', assumption: expect.stringContaining(CLASSIC_SERVER_ITEM_RULE) }),
    );
  });

  it('fires a trinket on melee hits and says the Orc bonus does not apply', () => {
    const profile = wearing('two_hand_arms', { trinket1: { itemId: HEART_OF_WYRMTHALAK } });
    expect(damageFrom(profile, 'Heart of Wyrmthalak')).toBeGreaterThan(0);
    const [assumed] = runCheckedBatch(profile).assumed.filter((effect) => effect.source === 'Heart of Wyrmthalak');
    expect(assumed?.assumption).toContain(WYRMTHALAK_RULE);
    expect(assumed?.assumption).toContain('does not apply: the bonus is against Orcs');
  });

  it('answers the boss\'s swings at a tank: thorns, a shield spike and a struck proc', () => {
    const profile = wearing('prot_warr', {
      ring1: { itemId: NAGLERING },
      shield: { itemId: SKULLFLAME_SHIELD, enchantId: THORIUM_SPIKE },
    }, 8);
    const { result, unmodelled } = runCheckedBatch(profile);
    const damage = (name: string) => result.abilities.find((ability) => ability.abilityName === name)?.damage ?? 0;
    expect(damage('Naglering')).toBeGreaterThan(0);
    expect(damage('Thorium Spike (20-30)')).toBeGreaterThan(0);
    expect(damage('Skullflame Shield')).toBeGreaterThan(0);
    expect(unmodelled.filter((effect) => effect.slot === 'shield' || effect.slot === 'ring1')).toEqual([]);
  });

  it('never fires a struck effect for a damage dealer, whom the boss never swings at', () => {
    expect(damageFrom(wearing('two_hand_arms', { ring1: { itemId: NAGLERING } }), 'Naglering')).toBe(0);
  });

  it('rolls the same fight twice from one seed', () => {
    const profile = wearing('two_hand_arms', { trinket1: { itemId: HEART_OF_WYRMTHALAK } });
    expect(runCheckedBatch(profile).result.dpsSamples).toEqual(runCheckedBatch(profile).result.dpsSamples);
  });
});

describe('buffs, Use effects and ability changes', () => {
  it('procs Insight on spellcasts, no more than once every 45 sec', () => {
    const staff = PRESETS_BY_ID.get('mage_frost')!.build().equipment.twoHand!;
    const profile = wearing('mage_frost', { twoHand: { itemId: staff.itemId, enchantId: INSIGHT } }, 1);
    const { result } = runCheckedBatch(profile);
    const procs = aurasApplied(result.representative.timeline, 'gear:twoHand:spellcast-spirit');
    expect(procs.length).toBeGreaterThan(0);
    const times = procs.map((event) => event.timestamp);
    times.slice(1).forEach((time, index) => expect(time - times[index]!).toBeGreaterThanOrEqual(45_000));
  });

  it('uses a buff trinket at the pull and again when it is ready', () => {
    const profile = wearing('mage_frost', { trinket1: { itemId: BURST_OF_KNOWLEDGE } }, 1);
    const { result } = runCheckedBatch(profile);
    const uses = aurasApplied(result.representative.timeline, 'gear:trinket1:mana-cost-use').map((event) => event.timestamp);
    expect(uses[0]).toBe(0);
    if (uses.length > 1) expect(uses[1]! - uses[0]!).toBeGreaterThanOrEqual(6 * 60_000);
  });

  it('wears the Admiral\'s Hat buff for the whole fight and says it was used before the pull', () => {
    const profile = wearing('prot_warr', { head: { itemId: ADMIRALS_HAT } }, 1);
    const { result, assumed } = runCheckedBatch(profile);
    expect(aurasApplied(result.representative.timeline, 'gear:head:party-stamina-use')).toHaveLength(1);
    expect(assumed).toContainEqual(expect.objectContaining({ source: "Admiral's Hat", assumption: expect.stringContaining('used before the pull') }));
  });

  it('grants Wolfshead Helm\'s energy from Shifting Power', () => {
    const profile = wearing('druid_cat', { head: { itemId: WOLFSHEAD_HELM } }, 2);
    const { result } = runCheckedBatch(profile);
    const shifts = result.abilities.find((ability) => ability.abilityName === 'Shifting Power')?.uses ?? 0;
    const energy = result.resources.find((flow) => flow.resource === 'energy');
    const fromHelm = energy?.gained.find((gain) => gain.sourceName === 'Wolfshead Helm');
    expect(shifts).toBeGreaterThan(0);
    expect(fromHelm?.count).toBeCloseTo(shifts, 5);
  });

  it('raises Shock damage with the Totem of Rage', () => {
    const base = wearing('shaman_elemental', {}, 2);
    const withTotem = wearing('shaman_elemental', { relic: { itemId: TOTEM_OF_RAGE } }, 2);
    const shock = (profile: CharacterProfile) =>
      runCheckedBatch(profile).result.abilities.filter((ability) => /Shock/.test(ability.abilityName)).reduce((sum, ability) => sum + ability.damage, 0);
    expect(shock(withTotem)).toBeGreaterThan(shock(base));
  });

  it('adds "+N Weapon Damage" to every weapon worn with it', () => {
    const profile = PRESETS_BY_ID.get('dw_fury')!.build();
    const before = weaponsForEquipment(profile.equipment, 'dual_wield');
    const after = weaponsForEquipment({ ...profile.equipment, wrists: { itemId: DARKMANTLE_BRACERS } }, 'dual_wield');
    expect(after.mainHand!.baseDamage - before.mainHand!.baseDamage).toBe(1);
    expect(after.offHand!.baseDamage - before.offHand!.baseDamage).toBe(1);
  });
});
