import { buildMemberProfile } from '../member/buildMemberProfile';
import { unmodelledEffects } from '../runCheckedBatch';
import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import type { GuildPlan } from '../types/planner/GuildPlan';
import type { MemberPlan } from '../types/planner/MemberPlan';
import type { PlanOptions } from '../types/planner/PlanOptions';
import type { SimMember } from '../types/SimMember';
import { candidatesFor } from './candidates';
import { guildCraftables } from './craftables';
import { engineGaps } from './engineGaps';
import { planSlots } from './planMember';
import { roleOf } from './roleOf';

/**
 * Every member's plan from what the guild knows how to make. `guild` is the whole
 * roster's recipes, whichever members are planned.
 */
export async function planGuild(
  members: readonly SimMember[],
  guild: readonly GuildMemberRecipes[],
  data: GameData,
  options: PlanOptions,
): Promise<GuildPlan> {
  const craftables = guildCraftables(guild, data);
  const plan = async (member: SimMember): Promise<MemberPlan> => {
    const built = buildMemberProfile(member);
    if (!built.ok) return built;
    const { slug, presetId, profile } = built;
    const role = roleOf(presetId, profile);
    const recipes = guild.find((candidate) => candidate.slug === slug);
    const candidates = candidatesFor(profile, craftables, recipes, data);
    return {
      ok: true,
      slug,
      presetId,
      role,
      notCounted: { worn: unmodelledEffects(profile), abilities: engineGaps(profile, role) },
      slots: await planSlots(profile, role, candidates, options),
    };
  };
  // All members at once: one member's few jobs would leave most of the threads idle.
  return { members: await Promise.all(members.map(plan)), unsimulatable: craftables.unsimulatable };
}
