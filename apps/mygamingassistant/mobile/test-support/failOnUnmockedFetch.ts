import { API_BASE_URL } from "../src/constants/api";
import { GAMES } from "./gameFixtures";
import { liveStatus } from "./wowStatusFixtures";
import { isUnmockedFetchAllowed, recordUnmockedFetch, resetUnmockedFetches, unmockedFetches } from "./unmockedFetch";

function requestedUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

/**
 * What every screen asks for as it opens, answered here with DEFAULT fixtures (the games list, a live server status and no map captures) so a test
 * that isn't about them needn't mock them, and never reaches the real server. A test that is about them replaces `fetch` itself.
 */
const OPENING_REQUESTS: Record<string, () => unknown> = {
  [`${API_BASE_URL}/games`]: () => GAMES,
  [`${API_BASE_URL}/wow/server-status`]: () => liveStatus(),
  [`${API_BASE_URL}/wow/map-captures`]: () => ({ captures: [] }),
};

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

// Any other network call the test doesn't mock throws with its address instead of reaching a real server. The app often
// swallows that failure (the API layer turns it into an error state), so the call is also recorded and the test fails after it
// ends, unless it opted out with `allowUnmockedFetch()`.
beforeEach(() => {
  resetUnmockedFetches();
  globalThis.fetch = jest.fn(async (input: Parameters<typeof fetch>[0]) => {
    const url = requestedUrl(input);
    const answer = OPENING_REQUESTS[url.split("?")[0]];
    if (answer) return json(answer());
    recordUnmockedFetch(url);
    throw new Error(`Unmocked network call: ${url}`);
  }) as unknown as typeof fetch;
});

afterEach(() => {
  if (!isUnmockedFetchAllowed()) expect(unmockedFetches()).toEqual([]);
});
