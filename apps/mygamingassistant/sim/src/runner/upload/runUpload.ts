import { loadGameData } from '../../planner/loadGameData';
import { guildCraftables } from '../../planner/craftables';
import { prepareMember } from '../../planner/prepareMember';
import type { UploadOptions } from '../../types/planner/UploadOptions';
import type { UploadSummary } from '../../types/planner/UploadSummary';
import type { SimMember } from '../../types/SimMember';
import { ApiError } from '../api/ApiError';
import { STALE_SHEET } from '../../config/simApi';
import { openExecutor } from '../openExecutor';
import { outputDir } from '../outputDir';
import { selectMembers } from '../selectMembers';
import { memberSubmission } from './memberSubmission';

/**
 * Fetches the inputs, simulates what the server doesn't hold and posts each
 * member as it finishes. Writes only the job cache. Nothing returned or thrown
 * names a member or their gear.
 */
export async function runUpload(options: UploadOptions): Promise<UploadSummary> {
  outputDir(options.out);
  const { api } = options;
  const inputs = await api.inputs();
  const members = selectMembers(inputs.members, options);
  const cache = new Map((await api.cache()).map((member) => [member.slug, member]));
  const data = loadGameData();
  const craftables = guildCraftables(inputs.guild, data);

  const { versions, stats, executor } = openExecutor(options.out, options.workers);
  const totals = { posted: 0, unsimulatable: 0, stale: 0, computed: 0, unchanged: 0, removed: 0 };
  const failures: string[] = [];
  const upload = async (member: SimMember): Promise<void> => {
    try {
      const prepared = prepareMember(member, inputs.guild, craftables, data);
      const submission = await memberSubmission(member, prepared, cache.get(member.slug), versions, {
        executor,
        iterations: options.iterations,
        rerunIterations: options.rerunIterations,
      });
      const response = await api.post(submission);
      totals.posted += 1;
      totals.unsimulatable += submission.plan ? 0 : 1;
      totals.computed += response.computed;
      totals.unchanged += response.unchanged;
      totals.removed += response.removed;
    } catch (error) {
      // Changing gear during a run is ordinary: the next run simulates the new sheet.
      if (error instanceof ApiError && error.code === STALE_SHEET) totals.stale += 1;
      // Any other message could quote the member: only its kind is kept.
      else failures.push(error instanceof ApiError ? error.message : (error as Error).name);
    }
  };
  try {
    // All members at once: one member's few jobs would leave most of the threads idle.
    await Promise.all(members.map(upload));
  } finally {
    await executor.close();
  }
  return { ...totals, members: members.length, failures, stats };
}
