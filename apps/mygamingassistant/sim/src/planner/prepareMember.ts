import { buildMemberProfile } from '../member/buildMemberProfile';
import { assumedEffects, unmodelledEffects } from '../effects/wornEffectsOf';
import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import type { Craftables } from '../types/planner/Craftables';
import type { PreparedMember } from '../types/planner/PreparedMember';
import type { SimMember } from '../types/SimMember';
import { resistCandidates } from '../resist/resistCandidates';
import { candidatesFor } from './candidates';
import { engineGaps } from './engineGaps';
import { roleOf } from './roleOf';
import { uncomparedCraftsFor } from './uncomparedCrafts';

/** Everything about one member's plan that needs no sampling. */
export function prepareMember(
  member: SimMember,
  guild: readonly GuildMemberRecipes[],
  craftables: Craftables,
  data: GameData,
): PreparedMember {
  const built = buildMemberProfile(member);
  if (!built.ok) return built;
  const { slug, presetId, profile, assumptions } = built;
  const role = roleOf(presetId, profile);
  const recipes = guild.find((candidate) => candidate.slug === slug);
  const candidates = candidatesFor(profile, craftables, recipes, data);
  return {
    ok: true,
    slug,
    presetId,
    profile,
    role,
    notCounted: {
      worn: unmodelledEffects(profile),
      assumed: assumedEffects(profile),
      abilities: engineGaps(profile, role),
      crafts: uncomparedCraftsFor(profile, craftables.unsimulatable, recipes, data),
      assumptions,
    },
    candidates,
    resist: resistCandidates(profile, candidates),
  };
}
