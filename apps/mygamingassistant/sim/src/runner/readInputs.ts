import { readFileSync } from 'node:fs';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import type { RunInputs } from '../types/planner/RunInputs';
import type { SimMember } from '../types/SimMember';

function readMembers<T>(path: string, keys: readonly string[]): { members: T[]; unavailable?: unknown[] } {
  const file = JSON.parse(readFileSync(path, 'utf8')) as { members?: unknown; unavailable?: unknown[] };
  if (!Array.isArray(file.members)) throw new Error(`${path} has no "members" list`);
  for (const member of file.members as Record<string, unknown>[]) {
    const missing = keys.filter((key) => !(key in member));
    if (missing.length > 0) throw new Error(`${path}: a member lacks ${missing.join(', ')}`);
  }
  return file as { members: T[]; unavailable?: unknown[] };
}

/** The two files the operator downloads: the sim export and the guild's Help data. */
export function readInputs(exportPath: string, guildPath: string): RunInputs {
  const exported = readMembers<SimMember>(exportPath, ['slug', 'class_id', 'race', 'level', 'talents', 'items']);
  const guild = readMembers<GuildMemberRecipes>(guildPath, [
    'slug',
    'recipe_ability_ids',
    'professions',
    'professions_known',
  ]);
  return { members: exported.members, unavailable: exported.unavailable ?? [], guild: guild.members };
}
