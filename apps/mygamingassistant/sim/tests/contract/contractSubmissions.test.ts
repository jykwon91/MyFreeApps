/**
 * The rules across fields of the API's post that its schema checks (CI also runs the posts through
 * the schema itself: validate_contract_submissions.py), for every preset and every recipe.
 */
import { describe, expect, it } from 'vitest';
import { contractSubmissions } from './contractSubmissions';

describe('the posts the runner makes for a guild that knows every recipe', () => {
  it('list each candidate once per slot and focus, each with a key of its own', async () => {
    for (const { plan } of await contractSubmissions()) {
      expect(plan).not.toBeNull();
      const results = plan!.results;
      const candidates = results.map((r) => `${r.focus} ${r.slot} ${r.kind} ${r.candidate_id}`);
      expect(new Set(candidates).size).toBe(candidates.length);
      // The runner skips a result whose key the website holds, and the website finds it by candidate.
      expect(new Set(results.map((r) => r.cache_key)).size).toBe(results.length);
      expect(results.map((r) => r.cache_key)).not.toContain(plan!.baseline.cache_key);
    }
  }, 120_000);

  it('post again without numbers what the website already holds', async () => {
    const posts = await contractSubmissions();
    const later = posts.filter((_, i) => i % 2 === 1);
    for (const { plan } of later) {
      expect(plan!.baseline.metrics).toBeNull();
      expect(plan!.results.some((r) => r.outcome === null)).toBe(true);
      expect(plan!.results.some((r) => r.outcome !== null)).toBe(true);
    }
  }, 120_000);
});
