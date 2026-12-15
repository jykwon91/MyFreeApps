/** The client against a stubbed fetch. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { simApi } from '../../src/runner/api/simApi';

const TOKEN = 'made-up-token';
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function stubFetch(...replies: Response[]) {
  const calls = vi.fn<typeof fetch>(async () => replies.shift()!);
  vi.stubGlobal('fetch', calls);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('simApi', () => {
  it('refuses to send the token over plain http to another machine', () => {
    expect(() => simApi('http://example.org/api', TOKEN)).toThrow('https');
    expect(() => simApi('http://localhost:8004', TOKEN)).not.toThrow();
  });

  it('gets the members with the token and who knows what from the public guild help', async () => {
    const calls = stubFetch(
      reply({ guild_slug: 'made-up-guild', members: [], unavailable: [] }),
      reply({ members: [] }),
    );

    await simApi('https://example.org/api/', TOKEN).inputs();

    expect(calls.mock.calls.map(([url, init]) => [url, init!.headers, init!.redirect])).toEqual([
      ['https://example.org/api/wow/sim-export/members', { Authorization: `Bearer ${TOKEN}` }, 'error'],
      ['https://example.org/api/wow/guilds/made-up-guild/help', {}, 'error'],
    ]);
  });

  it.each([
    [409, { detail: 'stale_sheet' }, 'HTTP 409 stale_sheet'],
    [422, { detail: [{ msg: 'bad', input: 'made-up-name' }] }, 'HTTP 422 \\?: \\?'],
  ])('keeps only the error code of a %i', async (status, body, message) => {
    stubFetch(reply(body, status));

    const failed = simApi('https://example.org/api', TOKEN).post({ slug: 'made-up-name', sheet_hash: 'x', plan: null });

    await expect(failed).rejects.toThrow(new RegExp(`^POST /wow/sim-export/results: ${message}$`));
  });

  it("names where and what a refused post's validation errors were, and nothing that was sent", async () => {
    const error = (loc: unknown[], type: string) => ({ loc, type, msg: 'made-up-name is bad', input: 'made-up-gear' });
    stubFetch(
      reply(
        {
          detail: [
            error(['body', 'plan'], 'duplicate_candidate'),
            error(['body', 'plan', 'results', 12, 'crafters'], 'too_long'),
            // A location or type the schema couldn't have written is not repeated.
            error(['body', 'plan', 'made-up name'], 'Made Up'),
            error(['body', 'plan', 'madeUpName'], 'extra_forbidden'),
            ...Array.from({ length: 4 }, (_, i) => error(['body', 'plan', 'results', i, 'name'], 'string_too_long')),
          ],
        },
        422,
      ),
    );

    const failed = simApi('https://example.org/api', TOKEN).post({ slug: 'made-up-name', sheet_hash: 'x', plan: null });

    await expect(failed).rejects.toMatchObject({
      message:
        'POST /wow/sim-export/results: HTTP 422 plan: duplicate_candidate; plan.results.12.crafters: too_long; ' +
        'plan.?: ?; plan.?: extra_forbidden; plan.results.0.name: string_too_long; 3 more',
    });
  });
});
