import { FIRST_ITERATIONS, RERUN_ITERATIONS } from '../../config/planner';
import { firstJobs, memberJudge, notCountedFor } from '../../planner/planMember';
import type { CacheMember } from '../../types/api/CacheMember';
import type { MemberSubmission } from '../../types/api/MemberSubmission';
import type { PlanOptions } from '../../types/planner/PlanOptions';
import type { PreparedMember } from '../../types/planner/PreparedMember';
import type { SimVersions } from '../../types/planner/SimVersions';
import type { SimMember } from '../../types/SimMember';
import { cacheKey } from './cacheKey';
import { candidateId, fightMetrics, submittedOutcome } from './submissionMappers';

/** One member's post: only what the server doesn't already hold is simulated. */
export async function memberSubmission(
  member: SimMember,
  prepared: PreparedMember,
  cached: CacheMember | undefined,
  versions: SimVersions,
  options: PlanOptions,
): Promise<MemberSubmission> {
  const { slug, sheet_hash } = member;
  if (!prepared.ok) return { slug, sheet_hash, plan: null };

  const { profile, role, presetId, notCounted, candidates } = prepared;
  const { iterations = FIRST_ITERATIONS, rerunIterations = RERUN_ITERATIONS } = options;
  const { baseline, judge } = memberJudge(profile, role, options);
  const keyOf = (candidate: (typeof candidates)[number] | null) =>
    cacheKey(firstJobs(profile, role, candidate, iterations), versions, iterations, rerunIterations);
  const stored = new Set(cached?.result_keys);

  const baselineKey = keyOf(null);
  const results = candidates.map(async (candidate) => {
    const key = keyOf(candidate);
    return {
      slot: candidate.slot,
      kind: candidate.kind,
      candidate_id: candidateId(candidate),
      name: candidate.name,
      crafters: candidate.crafters,
      needs: candidate.kind === 'item' ? candidate.needs : null,
      cache_key: key,
      not_counted: notCountedFor(profile, candidate),
      outcome: stored.has(key) ? null : submittedOutcome(await judge(candidate)),
    };
  });
  const metrics = cached?.baseline_key === baselineKey ? null : baseline().then(fightMetrics);
  const [ownMetrics, ...judged] = await Promise.all([metrics, ...results]);
  return {
    slug,
    sheet_hash,
    plan: {
      mode: role,
      preset_id: presetId,
      baseline: { cache_key: baselineKey, not_counted: notCounted, metrics: ownMetrics },
      results: judged,
    },
  };
}
