import { readFileSync } from 'node:fs';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import type { RunInputs } from '../types/planner/RunInputs';
import type { SimMember } from '../types/SimMember';

function memberList<T>(value: unknown, source: string, keys: readonly string[]): T[] {
  const members = (value as { members?: unknown } | null)?.members;
  if (!Array.isArray(members)) throw new Error(`${source} has no "members" list`);
  for (const member of members as Record<string, unknown>[]) {
    const missing = keys.filter((key) => !(key in member));
    if (missing.length > 0) throw new Error(`${source}: a member lacks ${missing.join(', ')}`);
  }
  return members as T[];
}

/** The members of a `GET /wow/sim-export/members` response. */
export const simMembers = (value: unknown, source: string): SimMember[] =>
  memberList(value, source, ['slug', 'class_id', 'race', 'level', 'talents', 'items', 'sheet_hash']);

/** The members of a `GET /wow/guilds/{slug}/help` response. */
export const guildMembers = (value: unknown, source: string): GuildMemberRecipes[] =>
  memberList(value, source, ['slug', 'recipe_ability_ids', 'professions', 'professions_known']);

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as { unavailable?: unknown[] };

/** The two files the operator downloads: the sim export and the guild's Help data. */
export function readInputs(exportPath: string, guildPath: string): RunInputs {
  const exported = json(exportPath);
  return {
    members: simMembers(exported, exportPath),
    unavailable: exported.unavailable ?? [],
    guild: guildMembers(json(guildPath), guildPath),
  };
}
