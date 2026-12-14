/** What the guild can make for a member that the sim can't run. All members are made up. */
import { describe, expect, it } from 'vitest';
import { buildMemberProfile } from '../../src/member/buildMemberProfile';
import { guildCraftables } from '../../src/planner/craftables';
import { uncomparedCraftsFor } from '../../src/planner/uncomparedCrafts';
import { prepareMember } from '../../src/planner/prepareMember';
import { memberFromPreset } from '../memberFromPreset';
import { DATA, SPELL, armsMember, guildMate } from './syntheticGuild';

const spellOf = (name: string) => DATA.recipes.find((recipe) => recipe.name === name)!.spell;

function uncompared(names: string[], member = armsMember(), mate = {}) {
  const built = buildMemberProfile(member);
  if (!built.ok) throw new Error(built.reasons.join('\n'));
  const guild = [guildMate('crafter', names.map(spellOf), mate)];
  const craftables = guildCraftables(guild, DATA);
  return uncomparedCraftsFor(built.profile, craftables.unsimulatable, guild[0], DATA);
}

const summary = (names: string[], member = armsMember()) =>
  uncompared(names, member).map((c) => `${c.kind} ${c.slot} ${c.name}`);

describe('crafts that were not compared', () => {
  it('names an enchant the sim does not model, on the slot it goes on', () => {
    expect(uncompared(['Enchant Chest - Minor Absorption'])).toEqual([
      { slot: 'chest', kind: 'enchant', name: 'Enchant Chest - Minor Absorption', item: null, crafters: ['crafter'] },
    ]);
  });

  it('names an item the sim cannot run, for a class that can wear it in its style', () => {
    expect(summary(['Golden Iron Destroyer'])).toEqual(['item twoHand Golden Iron Destroyer']);
    expect(uncompared(['Golden Iron Destroyer'])[0].item).toEqual(expect.any(Number));
  });

  it('leaves out a weapon the style has no hand for, and a kind the class cannot use', () => {
    expect(summary(['Golden Iron Destroyer'], memberFromPreset('dw_fury'))).toEqual([]);
    expect(summary(['Wild Leather Vest'], memberFromPreset('dw_fury'))).toEqual(['item chest Wild Leather Vest']);
    expect(summary(['Golden Iron Destroyer'], memberFromPreset('rogue_combat'))).toEqual([]);
  });

  it('says nothing about a gathering enchant, which cannot change a fight', () => {
    const craftables = guildCraftables([guildMate('crafter', [spellOf('Enchant Gloves - Mining')])], DATA);

    expect(craftables.unsimulatable).toEqual([]);
  });

  it('travels with what every number of the member leaves out', () => {
    const guild = [guildMate('crafter', [SPELL.minorAbsorption])];
    const prepared = prepareMember(armsMember(), guild, guildCraftables(guild, DATA), DATA);

    expect(prepared.ok && prepared.notCounted.crafts.map((c) => c.name)).toEqual(['Enchant Chest - Minor Absorption']);
  });
});
