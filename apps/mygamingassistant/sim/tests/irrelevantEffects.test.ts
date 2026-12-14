import { describe, expect, it } from 'vitest';
import { CLIENT_ENCHANT_ID_BASE, CLIENT_ENCHANT_LIST, ITEMS_BY_ID, ITEM_SETS } from '../vendor/simforever/src/game/items/itemData';
import { PRESETS_BY_ID } from '../vendor/simforever/src/profiles/presets';
import type { CharacterProfile } from '../vendor/simforever/src/profiles/CharacterProfile';
import { runCheckedBatch } from '../src';
import { IRRELEVANT_EFFECT_RULES } from '../src/config/irrelevantEffects';
import { irrelevantRuleFor } from '../src/effects/irrelevantRuleFor';

/** Client "Speed Increase": "Increases movement speed by 8%." */
const SPEED_INCREASE = CLIENT_ENCHANT_ID_BASE + 8737;

const everyUnmodelledLine = [
  ...[...ITEMS_BY_ID.values()].flatMap((item) => item.unmodelled),
  ...CLIENT_ENCHANT_LIST.flatMap((enchant) => enchant.unmodelled),
  ...[...ITEM_SETS.values()].flatMap((set) => set.bonuses.flatMap((bonus) => bonus.unmodelled)),
].map((effect) => effect.text);

const withBoots = (presetId: string): CharacterProfile => {
  const profile = PRESETS_BY_ID.get(presetId)!.build();
  const feet = profile.equipment.feet!;
  return {
    ...profile,
    equipment: { ...profile.equipment, feet: { itemId: feet.itemId, enchantId: SPEED_INCREASE } },
    simulation: { ...profile.simulation, seed: 1, iterations: 1 },
  };
};

describe('irrelevant effects', () => {
  it.each([
    ['stealth-level', 'Increases your effective stealth detection level by 2.'],
    ['stealth-level', 'Increases your effective stealth level by 1.6.'],
    ['movement-speed', 'Run speed increased slightly.'],
    ['movement-speed', 'Increases movement speed by 8%.'],
    ['movement-speed', 'Increases run speed by 8%.'],
    ['movement-speed', 'Increases running and swimming speed by 5%.'],
    ['movement-speed', 'Increases the speed of your Ghost Wolf ability by 15%.'],
    ['movement-speed', 'Minor Speed'],
    ['movement-burst', 'Increases run speed by 40% for 10 sec. (6 min cooldown)'],
    ['fall-speed', 'Reduces your fall speed for 10 sec. (30 min cooldown)'],
    ['boss-stun', 'Stuns target for 1 sec.'],
    ['creature-only-control', 'Fear all Demons within $r yds for $d.'],
    ['loss-of-control-break', 'When struck in combat, has a 5% chance to remove a Snare effect from yourself. Can only occur once every 60 sec.'],
    ['pet-heal', 'Heal your pet for 450 to 750. (10 Min Cooldown)'],
    ['enemy-spells', 'Reduces the hit chance of Silence effects against you by 7%.'],
    ['caster-struck', 'Gives you a 50% chance to avoid interruption caused by damage while casting Mind Blast.'],
    ['ability-not-cast', 'Reduces the cooldown of your Fade ability by 2 sec.'],
    ['loot', 'Allows for acquisition of Scourgestones on behalf of the Argent Dawn.'],
    ['swim-speed', 'Increases swim speed by 15%.'],
    ['cosmetic', 'Impress others with your fashion sense.'],
    ['mounted-speed', 'Increases mounted movement speed by 4%.'],
    ['profession-skill', '+25 Fishing'],
    ['profession-skill', 'Lockpicking +4.'],
    ['falling', 'Reduces damage from falling.'],
    ['breathing', 'Underwater Breath lasts 50% longer than normal.'],
    ['minimap', 'Nearby elven gems appear on the minimap.'],
    ['battleground-return', 'Returns you to the sanctuary of Frostwolf Keep. (2 Min Cooldown)'],
    ['wearer-resistance', '+8 All Resistances.'],
    ['wearer-resistance', '+14 Fire Resistance'],
  ])('%s covers "%s"', (rule, text) => {
    expect(irrelevantRuleFor(text)?.id).toBe(rule);
  });

  it.each([
    '+21 Attack Power Vs Undead',
    'Restores 15 health per 5 sec.',
    'Summons the infernal spirit of Shahram.',
    'Increases movement speed by 4% in Mount Hyjal.',
    'Increases your effective stealth level by 1 in Forest and Grassland areas.',
    'Increases all Resistances by 3. Gain an additional 5 to all Resistances in Forest and Grassland areas.',
    'spell 13418: Minor Stealth',
  ])('leaves "%s" not modelled', (text) => {
    expect(irrelevantRuleFor(text)).toBeUndefined();
  });

  it('keeps movement speed not modelled for a Hunter, whose melee weave runs', () => {
    expect(irrelevantRuleFor('Run speed increased slightly.', 'hunter')).toBeUndefined();
    expect(irrelevantRuleFor('Run speed increased slightly.', 'warrior')?.id).toBe('movement-speed');
  });

  it('has no rule that matches nothing in the data', () => {
    const unused = IRRELEVANT_EFFECT_RULES.filter((rule) => !everyUnmodelledLine.some((text) => rule.pattern.test(text)));
    expect(unused.map((rule) => rule.id)).toEqual([]);
  });

  it('lists a worn irrelevant effect apart from the unmodelled ones, by class', () => {
    const warrior = runCheckedBatch(withBoots('two_hand_arms'));
    expect(warrior.irrelevant).toContainEqual(
      expect.objectContaining({ slot: 'feet', text: 'Increases movement speed by 8%.', rule: 'movement-speed' }),
    );
    expect(warrior.unmodelled.map((effect) => effect.text)).not.toContain('Increases movement speed by 8%.');

    // A Hunter's melee weave runs on it: modelled, so neither left out nor irrelevant.
    const hunter = runCheckedBatch(withBoots('bm_hunter'));
    expect(hunter.unmodelled.map((effect) => effect.text)).not.toContain('Increases movement speed by 8%.');
    expect(hunter.irrelevant).toEqual([]);
  });
});
