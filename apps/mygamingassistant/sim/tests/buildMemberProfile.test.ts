import { describe, expect, it } from 'vitest';
import { CLIENT_ENCHANT_ID_BASE, ENCHANTS_BY_ID } from '../vendor/simforever/src/game/items/itemData';
import { PRESETS_BY_ID, PROFILE_PRESETS } from '../vendor/simforever/src/profiles/presets';
import { runProfileBatch } from '../vendor/simforever/src/simulator';
import { buildMemberProfile } from '../src/member/buildMemberProfile';
import { ENGINE_TALENT_BY_ID } from '../src/member/talentMap';
import type { MemberProfileResult } from '../src/types/MemberProfileResult';
import type { SimItem } from '../src/types/SimItem';
import type { SimMember } from '../src/types/SimMember';
import { item, memberFromPreset } from './memberFromPreset';

function reasons(member: SimMember): string {
  const result = buildMemberProfile(member);
  return result.ok ? '' : result.reasons.join('\n');
}

function built(result: MemberProfileResult) {
  if (!result.ok) throw new Error(result.reasons.join('\n'));
  return result;
}

/** The member with one of their items changed. */
function withItem(member: SimMember, slot: string, changes: Partial<SimItem>): SimMember {
  return { ...member, items: member.items.map((i) => (i.slot === slot ? { ...i, ...changes } : i)) };
}

const arms = () => memberFromPreset('two_hand_arms');
const enchanted = (line: string): Partial<SimItem> => ({ enchantments: [line], permanently_enchanted: true });

describe('buildMemberProfile', () => {
  it.each(PROFILE_PRESETS.map((preset) => preset.id))(
    'builds a member geared and talented like the %s preset from their own inputs',
    (presetId) => {
      const source = PRESETS_BY_ID.get(presetId)!.build();

      const { profile } = built(buildMemberProfile(memberFromPreset(presetId)));

      expect(profile.character.name).toBe('test-member');
      expect(profile.talents).toEqual(source.talents);
      expect(Object.keys(profile.equipment).sort()).toEqual(Object.keys(source.equipment).sort());
      // The preset's own enchants are gone: this member has none.
      expect(Object.values(profile.equipment).filter((e) => e.enchantId !== undefined)).toEqual([]);
      expect(profile.benchmarkTemplateId).toBeUndefined();
    },
  );

  it.each(['druid_bear', 'druid_cat'])('tells feral %s from the talents', (presetId) => {
    expect(built(buildMemberProfile(memberFromPreset(presetId))).presetId).toBe(presetId);
  });

  it("keeps the preset's rotation, consumables and raid buffs, takes the member's race, and simulates", () => {
    const source = PRESETS_BY_ID.get('two_hand_arms')!.build();

    const { profile } = built(buildMemberProfile(memberFromPreset('two_hand_arms', { race: 'Night Elf' })));

    expect(profile.character.race).toBe('night_elf');
    expect(profile.consumables).toEqual(source.consumables);
    expect(profile.raidBuffs).toEqual(source.raidBuffs);
    const abilities = (p: typeof profile) => p.multiTarget?.rotation.entries.map((entry) => entry.abilityId);
    expect(abilities(profile)).toEqual(abilities(source));
    // The preset's orc racial stays listed but off for a night elf.
    expect(profile.multiTarget?.rotation.entries.find((entry) => entry.abilityId === 'blood_fury')?.disabled).toBe(true);
    const short = { ...profile, simulation: { ...profile.simulation, iterations: 5 } };
    expect(runProfileBatch(short).dps.mean).toBeGreaterThan(0);
  });

  it('puts on the enchant the armory names and ignores a temporary one', () => {
    const member = withItem(arms(), 'MAIN_HAND', {
      enchantments: ['Enchanted: Crusader', 'Sharpened +8'],
      permanently_enchanted: true,
    });

    expect(built(buildMemberProfile(member)).profile.equipment.twoHand?.enchantId).toBe(20034);
  });

  it('puts on a client enchant the engine has none of, by the armory name', () => {
    const member = withItem(arms(), 'HEAD', enchanted('Enchanted: Stamina +5 and Armor +40'));
    const enchantId = built(buildMemberProfile(member)).profile.equipment.head?.enchantId;

    expect(enchantId).toBe(CLIENT_ENCHANT_ID_BASE + 8490);
    expect(ENCHANTS_BY_ID.get(enchantId!)?.stats).toEqual({ armor: 40, stamina: 5 });
  });

  it('takes the client enchant where the engine offers its own on other slots only', () => {
    // The engine's "+9 Stamina" is a shield enchant; the armory has it on bracers.
    const member = withItem(arms(), 'WRIST', enchanted('Enchanted: Stamina +9'));
    const enchantId = built(buildMemberProfile(member)).profile.equipment.wrists?.enchantId;

    expect(enchantId).toBeGreaterThan(CLIENT_ENCHANT_ID_BASE);
    expect(ENCHANTS_BY_ID.get(enchantId!)?.stats).toEqual({ stamina: 9 });
  });

  it('knows an item by the name the client gives it when the capture has an older one', () => {
    const member = withItem(arms(), 'FINGER_1', { item_id: 260217, name: "Eagle's Head Signet" });

    expect(built(buildMemberProfile(member)).profile.equipment.ring1?.itemId).toBe(260217);
  });

  it('skips the slots a fight has no use for', () => {
    const member = arms();
    const extra = ['SHIRT', 'TABARD', 'AMMO'].map((slot) => item('chest', 1, { slot }));

    expect(reasons({ ...member, items: [...member.items, ...extra] })).toBe('');
  });

  it.each<[string, () => SimMember, RegExp]>([
    ['an unknown class', () => ({ ...arms(), class_id: 6 }), /class 6/],
    ['an unknown race', () => ({ ...arms(), race: 'Pandaren' }), /race Pandaren/],
    ['a race that cannot be the class', () => ({ ...arms(), race: 'High Order Skyborne', class_id: 9 }), /./],
    ['a lower level', () => ({ ...arms(), level: 59 }), /level 59/],
    ['talents not known', () => ({ ...arms(), talents: null }), /talents are not known/],
    ['no points spent', () => ({ ...arms(), talents: [] }), /no talent points/],
    ['an unknown talent', () => ({ ...arms(), talents: [...arms().talents!, { id: 1, rank: 1 }] }), /talent 1 is not/],
    ['a rank too high', () => ({ ...arms(), talents: [{ ...arms().talents![0], rank: 9 }] }), /has rank 9/],
    ['an unknown item', () => withItem(arms(), 'HEAD', { item_id: 1, name: 'Plain Hat' }), /Plain Hat .* is not in/],
    ['a random suffix', () => withItem(arms(), 'HEAD', { name: 'Some Helm of the Bear' }), /is not in the sim/],
    ['an unknown slot', () => withItem(arms(), 'HEAD', { slot: 'BAG' }), /no BAG slot/],
    ['an item in the wrong slot', () => withItem(arms(), 'HEAD', { slot: 'WAIST' }), /two items|does not let/],
    ['an unknown enchant', () => withItem(arms(), 'HEAD', enchanted('Enchanted: Made-up Glow')), /no "Made-up Glow"/],
    [
      'an enchant name the client gives to different enchants',
      () => withItem(arms(), 'HEAD', enchanted('Enchanted: +16 Armor')),
      /several client enchants/,
    ],
    [
      'a client enchant with nothing to simulate',
      () => withItem(arms(), 'HEAD', enchanted('Enchanted: Orb of Fire')),
      /"Orb of Fire" can't be simulated. The client row has no effect/,
    ],
    ['an unreadable enchant', () => withItem(arms(), 'HEAD', enchanted('Mystery')), /cannot be read/],
    ['an enchant not known', () => withItem(arms(), 'HEAD', { permanently_enchanted: null }), /is not known/],
    [
      'an item whose stats nobody has',
      () => withItem(arms(), 'WRIST', { item_id: 13409, name: 'Tearfall Bracers' }),
      /random suffix/,
    ],
    ['no items', () => ({ ...arms(), items: [] }), /no equipped items/],
    ['no weapon', () => ({ ...arms(), items: arms().items.filter((i) => i.slot !== 'MAIN_HAND') }), /needs twoHand/],
  ])('fails on %s', (_case, member, expected) => {
    expect(reasons(member())).toMatch(expected);
  });

  it('gives every reason at once', () => {
    const member = withItem({ ...arms(), race: 'Pandaren', talents: null }, 'HEAD', { slot: 'BAG' });

    expect(reasons(member).split('\n')).toHaveLength(3);
  });

  it('fails a hunter whose pet the preset cannot match', () => {
    const member = memberFromPreset('bm_hunter');
    const [loneWolf] = [...ENGINE_TALENT_BY_ID].find(([, talent]) => talent.id === 'lone_wolf')!;

    expect(reasons({ ...member, talents: [...member.talents!, { id: loneWolf, rank: 1 }] })).toMatch(/Lone Wolf/);
  });
});
