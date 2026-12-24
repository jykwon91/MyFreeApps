import { GAMES } from "./gameFixtures";
import { liveStatus } from "./wowStatusFixtures";

function requestedUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

/** What every screen asks for as it opens, answered here so a test that isn't about it needn't (and never reaches the real server). */
const OPENING_REQUESTS: Record<string, () => unknown> = {
  "/api/games": () => GAMES,
  "/api/wow/server-status": () => liveStatus(),
};

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

// A test that reaches the network without mocking it fails with the address it asked for, instead of calling a real server
// (or passing because a failure was swallowed).
beforeEach(() => {
  globalThis.fetch = jest.fn(async (input: Parameters<typeof fetch>[0]) => {
    const url = requestedUrl(input);
    const answer = OPENING_REQUESTS[new URL(url).pathname];
    if (answer) return json(answer());
    throw new Error(`Unmocked network call: ${url}`);
  }) as unknown as typeof fetch;
});
