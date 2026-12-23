import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import type { GuildHelpResponse } from "@mygamingassistant/api-client/wow/types/guild/guildHelpResponse";
import type { GuildSimMember } from "@mygamingassistant/api-client/wow/types/guild/sim/guildSimMember";
import type { GuildSimOption } from "@mygamingassistant/api-client/wow/types/guild/sim/guildSimOption";
import type { GuildSimResponse } from "@mygamingassistant/api-client/wow/types/guild/sim/guildSimResponse";

/** Blizzard recipe-ability ids that map to bracer enchants in enchanting.json: Inferior Stamina (+2), Minor Stamina (+3) and Minor Intellect (+3). */
export const ABILITY_INFERIOR_STAMINA = 4289;
export const ABILITY_MINOR_STAMINA = 4301;
export const ABILITY_MINOR_INTELLECT = 54401;
export const ENCHANT_NAMES = { inferiorStamina: "Enchant Bracer - Inferior Stamina", minorStamina: "Enchant Bracer - Minor Stamina", minorIntellect: "Enchant Bracer - Minor Intellect" } as const;
export const WORN_BRACERS = { slot: "WRIST", item_id: 1001, name: "Test Linen Bracers", item_level: 10, inventory_type: "WRIST", enchantments: [] as string[], permanently_enchanted: false };

/** "Test Character <n>": a level 60 Warlock with nothing worn and no profession, unless told otherwise. */
export function testHelpMember(n: number, patch: Partial<GuildHelpMember> = {}): GuildHelpMember {
  return {
    slug: `test-character-${n}`,
    name: "Test",
    surname: `Character ${n}`,
    class_name: "Warlock",
    level: 60,
    equipped: [],
    recipe_ability_ids: [],
    professions: [],
    professions_known: true,
    talents: null,
    ...patch,
  };
}

/** Character 1 wears bracers with no enchant; Character 2 is the Enchanter who knows three bracer enchants; Character 3 (level 30) wears bracers too and makes nothing. */
export function testHelpResponse(patch: Partial<GuildHelpResponse> = {}): GuildHelpResponse {
  return {
    members: [
      testHelpMember(1, { equipped: [{ ...WORN_BRACERS }] }),
      testHelpMember(2, {
        class_name: "Mage",
        recipe_ability_ids: [ABILITY_INFERIOR_STAMINA, ABILITY_MINOR_STAMINA, ABILITY_MINOR_INTELLECT],
        professions: [{ profession_id: PROFESSION_SKILL_LINES.enchanting, name: "Enchanting", skill: 120, max_skill: 150 }],
      }),
      testHelpMember(3, { class_name: "Warlock", level: 30, equipped: [{ ...WORN_BRACERS, item_id: 1002, name: "Test Cloth Wrist Wraps" }] }),
    ],
    ...patch,
  };
}

const NOTHING_LEFT_OUT = { gained: [], lost: [], assumptions: [], assumed: { gained: [], lost: [] } };

export function testSimOption(patch: Partial<GuildSimOption> = {}): GuildSimOption {
  return {
    kind: "enchant",
    candidate_id: 7457,
    name: ENCHANT_NAMES.minorStamina,
    crafters: ["test-character-2"],
    needs: null,
    verdict: "upgrade",
    metrics: [{ id: "dps", outcome: "better", gain: 0.0123, comparisons: [{ measure: "dps", outcome: "better" }] }],
    not_counted: NOTHING_LEFT_OUT,
    resistance: null,
    computed_at: "2026-12-14T06:00:00Z",
    ...patch,
  };
}

/** Character 1 simulated with one bracer enchant worth +1.2% DPS. */
export function testSimResponse(patch: Partial<GuildSimMember> = {}): GuildSimResponse {
  return {
    members: [
      {
        slug: "test-character-1",
        computed_at: "2026-12-14T06:00:00Z",
        not_counted: { worn: [], abilities: [], assumed: [], crafts: [], assumptions: [] },
        slots: [{ slot: "wrists", tried: 3, options: [testSimOption()], uncounted: [] }],
        resistance: [],
        ...patch,
      },
    ],
  };
}

/**
 * Character 1 with resistance fights stored: Fire has one bracer enchant taking 0 to 10, Frost has one taking 3 to 8, Nature was judged and has nothing.
 * It keeps `testSimResponse`'s one ordinary result (a member with none is not ranked by the sim, so has no fights either).
 */
export function testResistSimResponse(): GuildSimResponse {
  const slot = (resistance: number, name: string) => ({ slot: "wrists" as const, tried: 3, options: [testSimOption({ name, resistance })], uncounted: [] });
  return testSimResponse({
    resistance: [
      { school: "fire", worn: 0, slots: [slot(10, ENCHANT_NAMES.minorStamina)] },
      { school: "nature", worn: 0, slots: [] },
      { school: "frost", worn: 3, slots: [slot(8, ENCHANT_NAMES.minorStamina)] },
    ],
  });
}
