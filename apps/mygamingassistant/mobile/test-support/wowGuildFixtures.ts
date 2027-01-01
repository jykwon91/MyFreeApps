import { GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { PROFESSION_SKILL_LINES } from "@mygamingassistant/api-client/wow/data/professions/professionSkillLines";
import type { GuildCrafter } from "@mygamingassistant/api-client/wow/types/guild/guildCrafter";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildRecipe } from "@mygamingassistant/api-client/wow/types/guild/guildRecipe";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";

const HOUR_MS = 3_600_000;
/** An hour ago, as the roster's "updated" time: fresh, so no staleness note shows. */
export const guildFreshTime = () => new Date(Date.now() - HOUR_MS).toISOString();

const BASELINE = { day: "2026-11-05", level: null, honorable_kills: null, killing_blows: null, total_kills: null, dungeons_done: null } as const;

/** One member as `GET /wow/guilds/{slug}` lists them: "Test Character <n>", with every number Blizzard could send. */
export function testGuildMember(n: number, patch: Partial<GuildMember> = {}): GuildMember {
  return {
    slug: `test-character-${n}`,
    name: "Test",
    surname: `Character ${n}`,
    class_name: "Warlock",
    level: 60,
    item_level: 60,
    honorable_kills: 1000 - n * 100,
    killing_blows: 50 - n,
    deaths_from_players: n,
    total_kills: 5000 - n * 100,
    total_deaths: n,
    dungeons_done: Math.max(5 - n, 0),
    dungeon_kills: Math.max(5 - n, 0),
    top_boss_kills: null,
    top_boss_dungeon: null,
    exalted_reputations: null,
    baseline: { ...BASELINE, honorable_kills: 900 - n * 100 },
    professions: [],
    talents: null,
    rank: n,
    refreshed_at: guildFreshTime(),
    blizzard_updated_at: null,
    ...patch,
  };
}

/** Six members of different classes and levels: "Test Character 1" the Warrior guild master (rank 0), then lower ranks, with professions on two of them. */
export function testGuildMembers(): GuildMember[] {
  return [
    testGuildMember(1, { class_name: "Warrior", rank: 0, honorable_kills: 2000, professions: [{ id: PROFESSION_SKILL_LINES.tailoring, skill: 148, max_skill: 225 }] }),
    testGuildMember(2, { class_name: "Mage", professions: [{ id: PROFESSION_SKILL_LINES.tailoring, skill: 300, max_skill: 300 }, { id: PROFESSION_SKILL_LINES.enchanting, skill: 90, max_skill: 150 }] }),
    testGuildMember(3, { class_name: "Rogue", level: 45, item_level: 40 }),
    testGuildMember(4, { class_name: "Priest", level: 20, item_level: null }),
    testGuildMember(5, { class_name: "Mage", level: 52, item_level: 48, blizzard_updated_at: "2026-12-01T10:00:00Z" }),
    testGuildMember(6, { class_name: "Hunter", level: 33, item_level: 30 }),
  ];
}

/** A stored alliance guild with those members and one first (every dungeon cleared). */
export function testGuild(patch: Partial<GuildResponse> = {}): GuildResponse {
  return {
    slug: GUILD_SLUG,
    name: "Test Guild",
    faction: "alliance",
    roster_size: 7,
    roster_updated_at: guildFreshTime(),
    unlisted_members: [],
    refresh_failed: false,
    refresh_failed_at: null,
    can_refresh: true,
    refresh_available_at: null,
    gone: false,
    gains_window_days: 7,
    members: testGuildMembers(),
    milestones: [{ key: "all-dungeons", slug: "test-character-2", first_seen_day: "2026-11-12" }],
    ...patch,
  };
}

/** `count` members, "Test Character 1" the best on every number and each one after fewer honorable kills (`2000 - 10 n`), so the boards have as many rows as members. */
export function testGuildCrowd(count: number): GuildMember[] {
  return Array.from({ length: count }, (_, index) => {
    const n = index + 1;
    return testGuildMember(n, { honorable_kills: 2000 - n * 10, baseline: { ...BASELINE, honorable_kills: 1000 } });
  });
}

/** A member who knows a recipe, as `GET /wow/guilds/{slug}/recipes` lists them. */
export function testGuildCrafter(n: number, patch: Partial<GuildCrafter> = {}): GuildCrafter {
  return { slug: `test-character-${n}`, name: "Test", surname: `Character ${n}`, class_name: "Mage", skill: 148, max_skill: 225, ...patch };
}

/** A tailoring recipe the guild knows, with its crafters best first. */
export function testGuildRecipe(patch: Partial<GuildRecipe> = {}): GuildRecipe {
  return { id: 2963, name: "Bolt of Linen Cloth", profession_id: PROFESSION_SKILL_LINES.tailoring, crafters: [testGuildCrafter(2)], ...patch };
}
