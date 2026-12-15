/**
 * The runner's post for every member preset, in a made-up guild whose one crafter knows every recipe
 * the game data has: as many candidates, crafts and resistance fights as a real guild could give. The
 * numbers come from a stand-in executor, so this is about the post's shape, not what it says. Nobody
 * here is real.
 */
import { createHash } from 'node:crypto';
import { guildCraftables } from '../../src/planner/craftables';
import { prepareMember } from '../../src/planner/prepareMember';
import { memberSubmission } from '../../src/runner/upload/memberSubmission';
import { simVersions } from '../../src/runner/simVersions';
import { MEMBER_PRESETS } from '../../src/presets/memberPresets';
import type { MemberSubmission } from '../../src/types/api/MemberSubmission';
import type { JobResult } from '../../src/types/planner/JobResult';
import type { SimExecutor } from '../../src/types/planner/SimExecutor';
import type { SimJob } from '../../src/types/planner/SimJob';
import { memberFromPreset } from '../memberFromPreset';
import { DATA, guildMate } from '../planner/syntheticGuild';

const ALL_RECIPES = [...new Set(DATA.spellByAbilityId.values())];

/** Made-up numbers that differ by change and fight and by iteration, so every verdict and interval occurs. */
function standIn(job: SimJob): JobResult {
  const seed = createHash('sha256').update(JSON.stringify([job.candidate, job.fight])).digest();
  const spread = (byte: number, iteration: number) => byte + ((iteration * 37) % 11);
  const length = job.to - job.from;
  const each = (offset: number) => Array.from({ length }, (_, i) => spread(seed[offset], job.from + i));
  return {
    samples: { dps: each(0), tps: each(1), hps: each(2), deaths: each(3).map((v) => v % 3), damageTaken: each(4) },
    seconds: 0,
  };
}

const executor: SimExecutor = { run: async (job) => standIn(job), close: async () => {} };

/**
 * Each member's first post, then the one a later night makes when the website holds every other result
 * and the baseline: those are posted without numbers (`outcome` and `metrics` null).
 */
export async function contractSubmissions(): Promise<MemberSubmission[]> {
  // Professions not known, so a craft that needs one is offered with what it `needs`.
  const crafter = guildMate('made-up-crafter', ALL_RECIPES, { professions_known: false });
  const guild = [crafter];
  const craftables = guildCraftables(guild, DATA);
  const versions = simVersions();
  return Promise.all(
    MEMBER_PRESETS.map(async ({ id }) => {
      const slug = `made-up-${id.replaceAll('_', '-')}`;
      // The export's hash is a sha256, as the API checks.
      const member = memberFromPreset(id, { slug, sheet_hash: createHash('sha256').update(slug).digest('hex') });
      const prepared = prepareMember(member, guild, craftables, DATA);
      const options = { executor, iterations: 8, rerunIterations: 12 };
      const first = await memberSubmission(member, prepared, undefined, versions, options);
      const held = {
        slug,
        baseline_key: first.plan!.baseline.cache_key,
        result_keys: first.plan!.results.filter((_, i) => i % 2 === 0).map((r) => r.cache_key),
      };
      return [first, await memberSubmission(member, prepared, held, versions, options)];
    }),
  ).then((posts) => posts.flat());
}
