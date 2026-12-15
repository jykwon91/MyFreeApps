/** The upload against a stand-in website that stores what it is sent: real engine, few iterations. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runUpload } from '../../src/runner/upload/runUpload';
import { ApiError } from '../../src/runner/api/ApiError';
import { unixNewlines } from '../../src/runner/simVersions';
import type { CacheMember } from '../../src/types/api/CacheMember';
import type { MemberSubmission } from '../../src/types/api/MemberSubmission';
import type { SimApi } from '../../src/types/api/SimApi';
import { memberFromPreset } from '../memberFromPreset';
import { SPELL, armsMember, guildMate } from '../planner/syntheticGuild';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'sim-upload-'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const few = { iterations: 8, rerunIterations: 12, workers: 0 };

function website(members = [armsMember('made-up-arms')]) {
  const posts: MemberSubmission[] = [];
  const stored = new Map<string, CacheMember>();
  const api: SimApi = {
    inputs: async () => ({
      members,
      unavailable: [],
      guild: [guildMate('made-up-crafter', [SPELL.imperialChest, SPELL.arcaniteReaper, SPELL.greaterFireResistance])],
    }),
    cache: async () => [...stored.values()],
    post: async (submission) => {
      posts.push(submission);
      const { slug, plan } = submission;
      if (plan) {
        const result_keys = plan.results.map((r) => r.cache_key);
        stored.set(slug, { slug, baseline_key: plan.baseline.cache_key, result_keys });
      }
      const computed = plan?.results.filter((r) => r.outcome).length ?? 0;
      return { computed, unchanged: (plan?.results.length ?? 0) - computed, removed: 0, stale_members: 0 };
    },
  };
  return { api, posts, stored };
}

describe('runUpload', () => {
  it('posts every candidate with its numbers, then nothing it already posted', async () => {
    const { api, posts } = website();

    const first = await runUpload({ ...few, api, out: join(dir, 'a') });
    // A new folder: what saves the work is what the website holds, not the local job cache.
    const again = await runUpload({ ...few, api, out: join(dir, 'b') });

    const [sent, resent] = posts;
    expect(sent.sheet_hash).toBe('test');
    expect(sent.plan!.mode).toBe('dps');
    // Only the fire fight has anything to try (the fire cloak enchant), so it is the only resistance fight run.
    expect(sent.plan!.baseline.metrics).toMatchObject([
      { fight: 'target', resistance: null },
      { fight: 'resist_fire', resistance: expect.any(Number) },
    ]);
    expect(sent.plan!.results.length).toBeGreaterThan(1);
    // The fire cloak enchant is judged for the usual ranking and in the fire fight, and nowhere else.
    const fireCloak = sent.plan!.results.filter((r) => r.name.includes('Fire Resistance'));
    expect(fireCloak.map((r) => r.focus).sort()).toEqual(['fire', 'pve']);
    const inFire = fireCloak.find((r) => r.focus === 'fire')!;
    const worn = sent.plan!.baseline.metrics!.find((m) => m.fight === 'resist_fire')!.resistance!;
    expect(inFire.resistance).toBeGreaterThan(worn);
    expect(inFire.outcome!.metrics.map((m) => m.id)).toEqual(['survival', 'dps']);
    expect(sent.plan!.results.filter((r) => r.focus === 'pve').every((r) => r.resistance === null)).toBe(true);
    const [comparison] = sent.plan!.results[0].outcome!.metrics[0].comparisons;
    expect(comparison.measure).toBe('dps');
    expect(comparison.delta_low).toBeLessThanOrEqual(comparison.delta);
    expect(comparison.delta_high).toBeGreaterThanOrEqual(comparison.delta);
    expect(first).toMatchObject({ posted: 1, computed: sent.plan!.results.length, failures: [] });

    expect(resent.plan!.baseline.metrics).toBeNull();
    expect(resent.plan!.results.map((r) => r.outcome)).toEqual(sent.plan!.results.map(() => null));
    expect(resent.plan!.results.map((r) => r.cache_key)).toEqual(sent.plan!.results.map((r) => r.cache_key));
    expect(again.stats).toEqual({ cacheHits: 0, simulated: {} });
  }, 120_000);

  it('simulates only the candidate the website lacks', async () => {
    const { api, posts, stored } = website();
    await runUpload({ ...few, api, out: join(dir, 'c') });
    const known = stored.get('made-up-arms')!;
    stored.set('made-up-arms', { ...known, result_keys: known.result_keys.slice(1) });

    const summary = await runUpload({ ...few, api, out: join(dir, 'd') });

    expect(summary.computed).toBe(1);
    expect(posts[1].plan!.results.filter((r) => r.outcome)).toHaveLength(1);
  }, 120_000);

  it('posts no plan for a member who cannot be simulated', async () => {
    const { api, posts } = website([memberFromPreset('two_hand_arms', { slug: 'made-up-unknown', talents: null })]);

    const summary = await runUpload({ ...few, api, out: join(dir, 'e') });

    expect(posts).toEqual([{ slug: 'made-up-unknown', sheet_hash: 'test', plan: null }]);
    expect(summary).toMatchObject({ posted: 1, unsimulatable: 1 });
  }, 120_000);

  it('reports a refused post without naming the member', async () => {
    const { api } = website();
    const refusing: SimApi = {
      ...api,
      post: async () => {
        throw new ApiError('POST', '/wow/sim-export/results', 409, 'unknown_cache_key');
      },
    };

    const summary = await runUpload({ ...few, api: refusing, out: join(dir, 'f') });

    expect(summary).toMatchObject({ posted: 0, members: 1 });
    expect(summary.failures).toEqual(['POST /wow/sim-export/results: HTTP 409 unknown_cache_key']);
    expect(JSON.stringify(summary)).not.toContain('made-up');
  }, 120_000);

  it('leaves a member who changed gear during the run for the next one, without failing', async () => {
    const { api } = website();
    const changed: SimApi = {
      ...api,
      post: async () => {
        throw new ApiError('POST', '/wow/sim-export/results', 409, 'stale_sheet');
      },
    };

    const summary = await runUpload({ ...few, api: changed, out: join(dir, 'g') });

    expect(summary).toMatchObject({ posted: 0, members: 1, stale: 1, failures: [] });
  }, 120_000);

  it('splits the members between shards, each posted by exactly one', async () => {
    const slugs = ['made-up-d', 'made-up-b', 'made-up-e', 'made-up-a', 'made-up-c'];
    const { api, posts } = website(slugs.map((slug) => memberFromPreset('two_hand_arms', { slug, talents: null })));

    for (const index of [1, 2]) {
      await runUpload({ ...few, api, out: join(dir, `shard-${index}`), shard: { index, count: 2 } });
    }

    expect(posts.map((post) => post.slug).sort()).toEqual([...slugs].sort());
  }, 120_000);
});

describe('unixNewlines', () => {
  it('gives the same text for either checkout', () => {
    expect(unixNewlines(Buffer.from('a\r\nb\r\n'))).toBe(unixNewlines(Buffer.from('a\nb\n')));
  });
});
