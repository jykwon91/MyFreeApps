/** The whole runner on a made-up guild: real engine, few iterations. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildMemberProfile } from '../../src/member/buildMemberProfile';
import { resistFight } from '../../src/config/resistFights';
import { jobKey } from '../../src/runner/jobKey';
import { outputDir } from '../../src/runner/outputDir';
import { runPlan } from '../../src/runner/runPlan';
import { simVersions } from '../../src/runner/simVersions';
import { workerPool } from '../../src/runner/workerPool';
import type { GuildPlan } from '../../src/types/planner/GuildPlan';
import type { SimJob } from '../../src/types/planner/SimJob';
import type { SimVersions } from '../../src/types/planner/SimVersions';
import { PRESETS_BY_ID } from '../../vendor/simforever/src/profiles/presets';
import { ROLLED_RING, memberFromPreset, withItem } from '../memberFromPreset';
import { SPELL, armsMember, guildMate } from './syntheticGuild';

let dir: string;
const files = () => ({ exportPath: join(dir, 'export.json'), guildPath: join(dir, 'guild.json') });
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as GuildPlan;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'sim-plan-'));
  const members = [
    // A rolled item exists only where it is added: each worker thread adds it from the job, or the
    // engine would simulate the ring as not worn and the threaded results would differ.
    withItem(armsMember('made-up-arms'), 'FINGER_1', ROLLED_RING),
    memberFromPreset('prot_warr', { slug: 'made-up-tank' }),
    memberFromPreset('priest_holy', { slug: 'made-up-healer' }),
    memberFromPreset('two_hand_arms', { slug: 'made-up-unknown', talents: null }),
  ];
  const guild = [guildMate('made-up-crafter', [SPELL.imperialChest, SPELL.staminaShield, SPELL.arcaniteReaper])];
  writeFileSync(files().exportPath, JSON.stringify({ members, unavailable: [] }));
  writeFileSync(files().guildPath, JSON.stringify({ members: guild }));
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const few = { iterations: 8, rerunIterations: 12 };

describe('runPlan', () => {
  it('gives the same results on worker threads as on one, and reuses them from the cache', async () => {
    const inline = await runPlan({ ...files(), ...few, out: join(dir, 'inline'), workers: 0 });
    const threaded = await runPlan({ ...files(), ...few, out: join(dir, 'threads'), workers: 2 });
    const first = readFileSync(threaded.path, 'utf8');
    const again = await runPlan({ ...files(), ...few, out: join(dir, 'threads'), workers: 2 });

    expect(first).toBe(readFileSync(inline.path, 'utf8'));
    expect(readFileSync(again.path, 'utf8')).toBe(first);
    expect(Object.keys(threaded.stats.simulated)).not.toEqual([]);
    expect(again.stats.simulated).toEqual({});
    expect(again.stats.cacheHits).toBeGreaterThan(0);
  }, 120_000);

  it('plans each role and says why a member could not be', async () => {
    const { path } = await runPlan({ ...files(), ...few, out: join(dir, 'inline'), workers: 0 });
    const members = new Map(read(path).members.map((m) => [m.slug, m]));

    const arms = members.get('made-up-arms')!;
    const tank = members.get('made-up-tank')!;
    const healer = members.get('made-up-healer')!;
    if (!arms.ok || !tank.ok || !healer.ok) throw new Error('a made-up member could not be planned');
    expect([arms.role, tank.role, healer.role]).toEqual(['dps', 'tank', 'healer']);

    const chest = arms.slots.find((s) => s.slot === 'chest')!.kept[0];
    expect(chest).toMatchObject({ verdict: 'upgrade', candidate: { name: 'Imperial Plate Chest' } });
    // Its only lines are Imperial Plate's set bonuses, and one piece starts none of them.
    expect(chest.notCounted).toMatchObject({ gained: [], lost: [] });

    // A shield tank is offered the shield enchant and never the two-hander.
    expect(tank.slots.flatMap((s) => s.kept.map((r) => r.candidate.name))).not.toContain('Arcanite Reaper');
    const shield = tank.slots.find((s) => s.slot === 'shield')!.kept[0];
    expect(shield.metrics.map((m) => m.id)).toEqual(['survival', 'threat']);

    expect(healer.slots.flatMap((s) => s.kept.map((r) => r.metrics.map((m) => m.id)))).toEqual(
      healer.slots.flatMap((s) => s.kept.map(() => ['healing_tank', 'healing_raid'])),
    );
    expect(members.get('made-up-unknown')).toMatchObject({ ok: false });
  }, 120_000);

  it('fails a job that cannot run instead of hanging', async () => {
    const pool = workerPool(1);
    const candidate = { kind: 'enchant', slot: 'shield', spell: 1, enchantId: 1, name: 'x', crafters: [] } as const;
    const profile = PRESETS_BY_ID.get('two_hand_arms')!.build();

    await expect(pool.run({ profile, rolledItems: [], candidate, fight: 'target', from: 0, to: 1 })).rejects.toThrow(
      'nothing in shield to enchant',
    );
    await pool.close();
  });

  it('fails a job naming a rolled item it does not carry, instead of simulating without it', async () => {
    const built = buildMemberProfile(withItem(armsMember('made-up-arms'), 'FINGER_1', ROLLED_RING));
    if (!built.ok) throw new Error(built.reasons.join('\n'));
    const pool = workerPool(1);
    const job = { profile: built.profile, candidate: null, fight: 'target', from: 0, to: 1 } as const;

    await expect(pool.run({ ...job, rolledItems: [] })).rejects.toThrow("items this thread doesn't have");
    await pool.close();
  });

  it('refuses to write guild data into the repository', () => {
    expect(() => outputDir(fileURLToPath(new URL('../../runs', import.meta.url)))).toThrow('inside the repository');
    expect(outputDir(join(dir, 'x'))).toBe(join(dir, 'x'));
  });
});

describe('jobKey', () => {
  const versions: SimVersions = simVersions();
  const job: SimJob = {
    profile: PRESETS_BY_ID.get('two_hand_arms')!.build(),
    rolledItems: [],
    candidate: { kind: 'item', slot: 'chest', itemId: 12422, name: 'Chest', crafters: ['a'], needs: null },
    fight: 'target',
    from: 0,
    to: 3000,
  };
  const key = jobKey(job, versions);

  it('ignores what cannot change the samples', () => {
    const renamed = { ...job, candidate: { ...job.candidate!, name: 'Other', crafters: ['b'] } };
    const longer = { ...job, profile: { ...job.profile, simulation: { ...job.profile.simulation, iterations: 7 } } };

    expect([jobKey(renamed, versions), jobKey(longer, versions)]).toEqual([key, key]);
  });

  it.each([
    ['the profile', { ...job, profile: { ...job.profile, talents: {} } }, versions],
    ['the candidate', { ...job, candidate: null }, versions],
    ['the iterations', { ...job, from: 3000, to: 10000 }, versions],
    ['the fight', { ...job, fight: 'raid' }, versions],
    ['the engine commit', job, { ...versions, simforeverCommit: 'x' }],
    ['the package version', job, { ...versions, packageVersion: 'x' }],
    ['the item data', job, { ...versions, itemDataHash: 'x' }],
    ['the code', job, { ...versions, codeHash: 'x' }],
  ] as const)('changes with %s', (_, changed, with_) => {
    expect(jobKey(changed as SimJob, with_)).not.toBe(key);
  });

  it("changes a resistance fight's key with its boss spells, and no other fight's", () => {
    const fire: SimJob = { ...job, fight: 'resist_fire' };
    const frost: SimJob = { ...job, fight: 'resist_frost' };
    const keys = () => [jobKey(job, versions), jobKey(fire, versions), jobKey(frost, versions)];
    const before = keys();
    const hit = resistFight('fire').hits[0];
    const max = hit.max;
    hit.max = max + 1;
    try {
      const after = keys();
      expect([after[0], after[2]]).toEqual([before[0], before[2]]);
      expect(after[1]).not.toBe(before[1]);
    } finally {
      hit.max = max;
    }
  });
});
