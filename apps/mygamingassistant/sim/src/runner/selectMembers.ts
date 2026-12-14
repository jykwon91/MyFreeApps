import type { RunSettings } from '../types/planner/RunSettings';
import type { SimMember } from '../types/SimMember';

/**
 * The members this run plans. Shards deal them out in slug order, so runs that
 * fetch the same members cover each exactly once.
 */
export function selectMembers(members: readonly SimMember[], { member, shard }: RunSettings): readonly SimMember[] {
  const chosen = member ? members.filter((m) => m.slug === member) : members;
  if (member && chosen.length === 0) throw new Error('the --member given is not in the export');
  if (!shard) return chosen;
  return [...chosen]
    .sort((a, b) => a.slug.localeCompare(b.slug, 'en'))
    .filter((_, i) => i % shard.count === shard.index - 1);
}
