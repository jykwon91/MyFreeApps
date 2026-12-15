import { describe, expect, it } from 'vitest';
import { PROFILE_PRESETS, ProfileRefusedError, profileIssues, runCheckedBatch, type CharacterProfile } from '../src';

function preset(id: string): CharacterProfile {
  const found = PROFILE_PRESETS.find((p) => p.id === id);
  if (!found) throw new Error(`the ${id} preset is gone`);
  return found.build();
}

function wearing(slot: string, itemId: number): CharacterProfile {
  const profile = preset('prot_warr');
  return { ...profile, equipment: { ...profile.equipment, [slot]: { itemId } } };
}

describe('a profile with a missing input', () => {
  it.each([
    ['an unknown item', 'head', 999_999_999, 'Unknown item id'],
    ['an unknown slot', 'HEAD', 18478, 'Unknown equipment slot "HEAD"'],
    ['the wrong slot', 'legs', 18478, 'cannot be equipped in legs'],
    ['a refused item', 'head', 7357, "Elder's Hat (7357) can't be simulated. Its stats come from a random suffix"],
    ['an item of another class', 'gloves', 16391, "can't equip"],
    ['a missed capture the client can\'t fill', 'feet', 20039, "Dark Iron Boots (20039) can't be simulated"],
    ['a weapon the style would drop', 'twoHand', 13817, 'would be dropped'],
  ])('is refused: %s', (_, slot, itemId, reason) => {
    expect(() => runCheckedBatch(wearing(slot, itemId))).toThrow(ProfileRefusedError);
    expect(profileIssues(wearing(slot, itemId)).join('\n')).toContain(reason);
  });

  it('accepts every shipped preset', () => {
    expect(PROFILE_PRESETS.flatMap((p) => profileIssues(p.build()).map((issue) => `${p.id}: ${issue}`))).toEqual([]);
  });

  it('says which equipped effects the result takes on an assumption', () => {
    const { unmodelled, assumed } = runCheckedBatch({
      ...wearing('chest', 278449),
      simulation: { ...preset('prot_warr').simulation, iterations: 1 },
    });
    expect(unmodelled.map((effect) => effect.text)).not.toContain('+39 Attack Power Vs Undead');
    expect(assumed).toContainEqual(
      expect.objectContaining({
        slot: 'chest',
        source: 'Tunic of the Restless',
        text: '+39 Attack Power Vs Undead',
        rule: 'attack-power-vs-creature',
        assumption: expect.stringContaining('does not apply: the bonus is against Undead'),
      }),
    );
  });

  it('reads spell damage against a creature type as not against the boss', () => {
    const mage = preset('mage_frost');
    const { unmodelled, assumed } = runCheckedBatch({
      ...mage,
      equipment: { ...mage.equipment, cloak: { itemId: 279835 } },
      simulation: { ...mage.simulation, iterations: 1 },
    });
    expect(unmodelled.map((effect) => effect.text)).not.toContain('+5 Spell Damage Vs Elementals');
    expect(assumed).toContainEqual(
      expect.objectContaining({ text: '+5 Spell Damage Vs Elementals', rule: 'spell-damage-vs-creature-stat' }),
    );
  });
});
