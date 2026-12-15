/**
 * The sim runner's endpoints and the guild's sim read, against a real backend.
 *
 * The runner's flow: fetch the members, post one member's results, see the keys
 * in the cache and the ranked results in the public read, then remove them.
 *
 * Prereqs: backend on BACKEND_URL (default :8004). The runner tests need its
 * SIM_EXPORT_TOKEN in the environment; the flow also needs a stored level-60
 * guild member who has no sim results yet (it removes what it posts, so it never
 * touches a member whose results are real).
 */
import { test, expect, type APIRequestContext } from "@playwright/test";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8004";
const TOKEN = process.env.SIM_EXPORT_TOKEN;
const API = `${BACKEND_URL}/api/wow`;
const AUTH = { Authorization: `Bearer ${TOKEN}` };
const BASELINE_KEY = "a".repeat(64);
const RESULT_KEYS = ["1", "2", "3"].map((digit) => digit.repeat(64));

interface SimExport {
  guild_slug: string;
  members: { slug: string; sheet_hash: string }[];
}

function result(candidateId: number, gain: number, crafter: string) {
  return {
    focus: "pve",
    resistance: null,
    slot: "chest",
    kind: "item",
    candidate_id: candidateId,
    name: `E2E item ${candidateId}`,
    crafters: [crafter],
    needs: null,
    cache_key: RESULT_KEYS[candidateId - 1],
    not_counted: { gained: [], lost: [], assumptions: [] },
    outcome: {
      verdict: "upgrade",
      iterations: 10,
      metrics: [
        {
          id: "dps",
          outcome: "better",
          gain,
          comparisons: [
            {
              measure: "dps",
              baseline: 100,
              candidate: 100 * (1 + gain),
              delta: 100 * gain,
              delta_low: 100 * gain - 1,
              delta_high: 100 * gain + 1,
              gain,
              gain_low: gain,
              gain_high: gain,
              outcome: "better",
            },
          ],
        },
      ],
    },
  };
}

async function exported(request: APIRequestContext): Promise<SimExport> {
  const response = await request.get(`${API}/sim-export/members`, { headers: AUTH });
  expect(response.status()).toBe(200);
  return response.json();
}

test.describe("WoW Forever sim results API", () => {
  test.beforeEach(async ({ request }) => {
    const health = await request.get(`${BACKEND_URL}/health`).catch(() => null);
    test.skip(!health?.ok(), `backend not reachable at ${BACKEND_URL}`);
  });

  test("the runner's endpoints refuse a request without the token", async ({ request }) => {
    // 404 while the backend has no token configured, 401 once it has one.
    const wrong = { Authorization: "Bearer not-the-token" };
    for (const headers of [{}, wrong]) {
      const cache = await request.get(`${API}/sim-export/cache`, { headers });
      const post = await request.post(`${API}/sim-export/results`, { headers, data: {} });
      expect([401, 404]).toContain(cache.status());
      expect(post.status()).toBe(cache.status());
    }
  });

  test("the public read is only for the operator's guild", async ({ request }) => {
    const response = await request.get(`${API}/guilds/not-the-guild/sim`);
    expect(response.status()).toBe(404);
    expect(await response.json()).toEqual({ detail: "guild_not_found" });
  });

  test("posted results are cached, ranked for the guild and removable", async ({ request }) => {
    test.skip(!TOKEN, "SIM_EXPORT_TOKEN is not set");
    const { guild_slug: guild, members } = await exported(request);
    const cacheOf = async () => {
      const response = await request.get(`${API}/sim-export/cache`, { headers: AUTH });
      expect(response.status()).toBe(200);
      const body: { members: { slug: string; baseline_key: string; result_keys: string[] }[] } = await response.json();
      return body.members;
    };
    const cached = new Set((await cacheOf()).map((member) => member.slug));
    const member = members.find((candidate) => !cached.has(candidate.slug));
    test.skip(!member, "no level-60 member without sim results");
    const { slug, sheet_hash } = member!;
    const post = (data: object) => request.post(`${API}/sim-export/results`, { headers: AUTH, data });
    const body = {
      slug,
      sheet_hash,
      plan: {
        mode: "dps",
        preset_id: "two_hand_arms",
        baseline: {
          cache_key: BASELINE_KEY,
          not_counted: { worn: [], abilities: [] },
          metrics: [{ fight: "target", dps: 100, tps: 100, hps: 0, deaths: 0, damage_taken: 0 }],
        },
        results: [result(1, 0.01, slug), result(2, 0.03, slug), result(3, 0.02, slug)],
      },
    };

    try {
      const stale = await post({ ...body, sheet_hash: "0".repeat(64) });
      expect(stale.status()).toBe(409);
      expect(await stale.json()).toEqual({ detail: "stale_sheet" });

      const first = await post(body);
      expect(first.status()).toBe(200);
      expect(await first.json()).toMatchObject({ computed: 3, unchanged: 0 });
      expect((await cacheOf()).find((entry) => entry.slug === slug)).toEqual({
        slug,
        baseline_key: BASELINE_KEY,
        result_keys: RESULT_KEYS,
      });

      const read = await request.get(`${API}/guilds/${guild}/sim`);
      expect(read.status()).toBe(200);
      const own = (await read.json()).members.find((entry: { slug: string }) => entry.slug === slug);
      expect(own.slots).toHaveLength(1);
      expect(own.slots[0].tried).toBe(3);
      expect(own.slots[0].options.map((option: { candidate_id: number }) => option.candidate_id)).toEqual([2, 3]);
    } finally {
      expect((await post({ slug, sheet_hash, plan: null })).status()).toBe(200);
    }
    expect((await cacheOf()).map((entry) => entry.slug)).not.toContain(slug);
  });
});
