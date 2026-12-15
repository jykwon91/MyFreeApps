import { FIRST_ITERATIONS, RERUN_ITERATIONS } from '../../config/planner';
import { candidateId } from '../../planner/candidateId';
import { firstJobs, memberJudge, notCountedFor } from '../../planner/planMember';
import { resistanceWith } from '../../resist/resistCandidates';
import { resistFightKind } from '../../resist/resistFightKind';
import type { CacheMember } from '../../types/api/CacheMember';
import type { MemberSubmission } from '../../types/api/MemberSubmission';
import type { ResultSubmission } from '../../types/api/ResultSubmission';
import type { Candidate } from '../../types/planner/Candidate';
import type { Focus } from '../../types/planner/Focus';
import type { PlanOptions } from '../../types/planner/PlanOptions';
import type { PreparedMember } from '../../types/planner/PreparedMember';
import type { SimVersions } from '../../types/planner/SimVersions';
import type { ResistSchool } from '../../types/resist/ResistSchool';
import type { SimMember } from '../../types/SimMember';
import { cacheKey } from './cacheKey';
import { fightMetrics, submittedOutcome } from './submissionMappers';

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

  const { profile, role, presetId, notCounted, candidates, resist } = prepared;
  const { iterations = FIRST_ITERATIONS, rerunIterations = RERUN_ITERATIONS } = options;
  const stored = new Set(cached?.result_keys);
  const keyOf = (candidate: Candidate | null, focus: Focus) =>
    cacheKey(candidate, firstJobs(profile, role, candidate, iterations, focus), versions, iterations, rerunIterations);

  const focuses: { focus: Focus; school: ResistSchool | null; candidates: readonly Candidate[] }[] = [
    { focus: 'pve', school: null, candidates },
    ...resist.map(({ school, candidates: raising }) => ({ focus: school, school, candidates: raising })),
  ];
  const judged = focuses.flatMap(({ focus, school, candidates: tried }) => {
    const { judge } = memberJudge(profile, role, options, focus);
    return tried.map(async (candidate): Promise<ResultSubmission> => {
      const key = keyOf(candidate, focus);
      return {
        focus,
        slot: candidate.slot,
        kind: candidate.kind,
        candidate_id: candidateId(candidate),
        name: candidate.name,
        crafters: candidate.crafters,
        needs: candidate.kind === 'item' ? candidate.needs : null,
        cache_key: key,
        not_counted: notCountedFor(profile, candidate),
        resistance: school === null ? null : resistanceWith(profile, candidate, school),
        outcome: stored.has(key) ? null : submittedOutcome(await judge(candidate)),
      };
    });
  });

  // The member's own numbers in every fight: the usual ones and each school's.
  const baselineKey = cacheKey(
    null,
    focuses.flatMap(({ focus }) => firstJobs(profile, role, null, iterations, focus)),
    versions,
    iterations,
    rerunIterations,
  );
  const ownMetrics = async () => {
    const all = await Promise.all(focuses.map(({ focus }) => memberJudge(profile, role, options, focus).baseline()));
    const worn = new Map(resist.map(({ school, worn: value }) => [resistFightKind(school), value]));
    // A healer's two fights are in every focus: each fight once.
    return fightMetrics(Object.assign({}, ...all), worn);
  };
  const metrics = cached?.baseline_key === baselineKey ? null : ownMetrics();
  const [baselineMetrics, ...results] = await Promise.all([metrics, ...judged]);
  return {
    slug,
    sheet_hash,
    plan: {
      mode: role,
      preset_id: presetId,
      baseline: { cache_key: baselineKey, not_counted: notCounted, metrics: baselineMetrics },
      results,
    },
  };
}
