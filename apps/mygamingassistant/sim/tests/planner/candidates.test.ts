import { describe, expect, it } from 'vitest';
import { ENGINE_ENCHANT_BY_RECIPE } from '../../src/config/craftedEnchants';
import { ENGINE_SLOTS_BY_RECIPE_SLOT } from '../../src/config/enchantRecipeSlots';
import { HEALER_PRESET_IDS } from '../../src/config/roles';
import { buildMemberProfile } from '../../src/member/buildMemberProfile';
import { applyCandidate } from '../../src/planner/applyCandidate';
import { candidateId } from '../../src/planner/candidateId';
import { candidatesFor } from '../../src/planner/candidates';
import { guildCraftables } from '../../src/planner/craftables';
import type { Candidate } from '../../src/types/planner/Candidate';
import type { GameData } from '../../src/types/planner/GameData';
import { ENCHANTS, ENCHANTS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import { PROFILE_PRESETS } from '../../vendor/simforever/src/profiles/presets';
import { memberFromPreset } from '../memberFromPreset';
import { DATA, SPELL, armsMember, guildMate } from './syntheticGuild';

function profileOf(member = armsMember()) {
  const built = buildMemberProfile(member);
  if (!built.ok) throw new Error(built.reasons.join('\n'));
  return built.profile;
}

function candidates(spells: number[], data: GameData = DATA, mate = {}, profile = profileOf()) {
  const guild = [guildMate('crafter', spells, mate)];
  return candidatesFor(profile, guildCraftables(guild, data), guild[0], data);
}

const summary = (found: Candidate[]) => found.map((c) => `${c.kind} ${c.slot} ${c.name}`);

describe('what the guild can make for a member', () => {
  it('lists crafted items and enchants per slot, with who can make them', () => {
    const found = candidates([SPELL.imperialChest, SPELL.arcaniteReaper, SPELL.crusader]);

    expect(summary(found)).toEqual([
      'item chest Imperial Plate Chest',
      'item twoHand Arcanite Reaper',
      'enchant twoHand Enchant Weapon - Crusader',
    ]);
    expect(found[0].crafters).toEqual(['crafter']);
  });

  it('a temporary weapon buff is no enchant: the weapon holds none and still gets offered one', () => {
    const member = armsMember();
    const profile = profileOf({
      ...member,
      items: member.items.map((i) =>
        i.slot === 'MAIN_HAND' ? { ...i, enchantments: ['Sharpened +8'], permanently_enchanted: false } : i,
      ),
    });

    expect(profile.equipment.twoHand?.enchantId).toBeUndefined();
    expect(summary(candidates([SPELL.crusader], DATA, {}, profile))).toEqual(['enchant twoHand Enchant Weapon - Crusader']);
  });

  it('keeps two recipes that put on the same enchant apart, each with its own crafters', () => {
    const guild = [guildMate('impact', [SPELL.minorImpact]), guildMate('striking', [SPELL.greaterStriking])];
    const found = candidatesFor(profileOf(), guildCraftables(guild, DATA), undefined, DATA);

    expect(found.map((c) => [c.slot, c.name, c.crafters])).toEqual([
      ['twoHand', 'Enchant 2H Weapon - Minor Impact', ['impact']],
      ['twoHand', 'Enchant Weapon - Greater Striking', ['striking']],
    ]);
    expect(new Set(found.map(candidateId)).size).toBe(2);
  });

  it('offers only what somebody knows', () => {
    expect(candidates([])).toEqual([]);
  });

  it('keeps a two-hand enchant off a member who holds no two-hander', () => {
    const dualWield = profileOf(memberFromPreset('dw_fury'));

    expect(summary(candidates([SPELL.agilityTwoHand], DATA, {}, dualWield))).toEqual([]);
  });

  it('leaves out a bind-on-pickup craft for anyone but its crafter', () => {
    const bound: GameData = {
      ...DATA,
      recipes: DATA.recipes.map((r) =>
        r.spell === SPELL.imperialChest ? { ...r, creates: { ...r.creates!, bop: true } } : r,
      ),
    };

    expect(candidates([SPELL.imperialChest], bound)).toEqual([]);
    expect(candidates([SPELL.imperialChest], bound, { slug: 'test-member' })).toHaveLength(1);
  });

  it('leaves out the other faction, and a skill the member lacks', () => {
    const locked: GameData = { ...DATA, side: { '12422': 'alliance' }, requires: {} };
    const skilled: GameData = { ...DATA, side: {}, requires: { '12422': ['Engineering', 280] } };
    const crafter = { slug: 'test-member' };

    expect(candidates([SPELL.imperialChest], locked)).toEqual([]);
    expect(candidates([SPELL.imperialChest], skilled, crafter)).toEqual([]);
    expect(
      candidates([SPELL.imperialChest], skilled, { ...crafter, professions: [{ name: 'Engineering', skill: 300 }] }),
    ).toHaveLength(1);
    expect(candidates([SPELL.imperialChest], skilled, { ...crafter, professions_known: false })).toMatchObject([
      { needs: 'needs Engineering 280' },
    ]);
  });

  it('takes a recipe the engine has no enchant for from the enchant its spell applies', () => {
    const { enchants, unsimulatable } = guildCraftables([guildMate('crafter', [SPELL.minorStamina])], DATA);

    expect(unsimulatable).toEqual([]);
    expect(enchants).toMatchObject([{ name: 'Enchant Bracer - Inferior Stamina', slots: ['wrists'] }]);
    expect(ENCHANTS_BY_ID.get(enchants[0].enchantId)?.stats).toEqual({ stamina: 2 });
  });

  it('prefers the engine enchant a recipe is listed with', () => {
    const { enchants } = guildCraftables([guildMate('crafter', [SPELL.crusader])], DATA);

    expect(enchants).toMatchObject([{ enchantId: 20034 }]);
  });

  it('names the enchants the sim does not model all of, and why', () => {
    const { unsimulatable } = guildCraftables([guildMate('crafter', [SPELL.minorAbsorption])], DATA);

    expect(unsimulatable).toEqual([
      {
        kind: 'enchant', name: 'Enchant Chest - Minor Absorption', crafters: ['crafter'], slots: ['chest'],
        enchantId: expect.any(Number), reason: 'the sim doesn\'t model "spell 7445: Minor Absorption"',
      },
    ]);
  });

  it('keeps a client enchant on the crafted item that replaces the one it is on', () => {
    const member = armsMember();
    const profile = profileOf({
      ...member,
      items: member.items.map((i) =>
        i.slot === 'MAIN_HAND' ? { ...i, enchantments: ['Enchanted: Weapon Damage +4'], permanently_enchanted: true } : i,
      ),
    });
    const [reaper] = candidates([SPELL.arcaniteReaper], DATA, {}, profile);

    const applied = applyCandidate(profile, reaper);

    expect(applied.profile.equipment.twoHand?.enchantId).toBe(profile.equipment.twoHand?.enchantId);
    expect(applied.assumptions).toEqual(['twoHand: the new item gets your Weapon Damage +4 enchant again']);
  });

  it('carries the worn enchant onto a crafted item, and says so', () => {
    const profile = profileOf(
      (() => {
        const member = armsMember();
        return {
          ...member,
          items: member.items.map((i) =>
            i.slot === 'MAIN_HAND'
              ? { ...i, enchantments: ['Enchanted: Crusader'], permanently_enchanted: true }
              : i,
          ),
        };
      })(),
    );
    const [reaper] = candidates([SPELL.arcaniteReaper], DATA, {}, profile);

    const applied = applyCandidate(profile, reaper);

    expect(applied.profile.equipment.twoHand).toEqual({ itemId: 12784, enchantId: 20034 });
    expect(applied.assumptions).toEqual(['twoHand: the new item gets your Enchant Weapon - Crusader enchant again']);
  });
});

describe('the enchant table', () => {
  it.each([...ENGINE_ENCHANT_BY_RECIPE])('recipe %i is an enchant the engine has as %s', (spell, name) => {
    const recipe = DATA.recipes.find((candidate) => candidate.spell === spell);
    const slots = ENGINE_SLOTS_BY_RECIPE_SLOT.get(/^Enchant (.+?) - /.exec(recipe?.name ?? '')?.[1] ?? '') ?? [];
    const enchant = ENCHANTS.find((candidate) => candidate.name === name);

    expect(recipe?.enchant).toBe(true);
    expect(slots.filter((slot) => enchant?.slots.includes(slot))).not.toEqual([]);
  });
});

describe('the healer presets', () => {
  it('are the ones described as healers', () => {
    const described = PROFILE_PRESETS.filter((preset) => preset.detail.includes('a healer')).map((p) => p.id);

    expect([...HEALER_PRESET_IDS].sort()).toEqual(described.sort());
  });
});
