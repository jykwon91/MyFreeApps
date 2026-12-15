import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import type { GuildPlan } from '../types/planner/GuildPlan';
import type { MemberPlan } from '../types/planner/MemberPlan';
import type { PlanOptions } from '../types/planner/PlanOptions';
import type { SimMember } from '../types/SimMember';
import { guildCraftables } from './craftables';
import { planSlots } from './planMember';
import { prepareMember } from './prepareMember';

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
    const prepared = prepareMember(member, guild, craftables, data);
    if (!prepared.ok) return prepared;
    const { slug, presetId, profile, role, notCounted, candidates } = prepared;
    const [slots, resist] = await Promise.all([
      planSlots(profile, role, candidates, options),
      Promise.all(
        prepared.resist.map(async ({ school, worn, candidates: raising }) => ({
          school,
          worn,
          slots: await planSlots(profile, role, raising, options, school),
        })),
      ),
    ]);
    return { ok: true, slug, presetId, role, notCounted, slots, resist };
  };
  // All members at once: one member's few jobs would leave most of the threads idle.
  return { members: await Promise.all(members.map(plan)), unsimulatable: craftables.unsimulatable };
}
