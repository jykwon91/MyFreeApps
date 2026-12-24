import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { GAMES } from "./gameFixtures";
import { testCharacter, testCharacterSections } from "./wowCharacterFixtures";
import { priceList } from "./wowPriceFixtures";
import { refreshState } from "./wowPriceHarness";
import { liveStatus } from "./wowStatusFixtures";
import { recordUnmockedFetch } from "./unmockedFetch";

// `serve` takes over every API call a test makes, so the ones every screen makes as it opens are answered here too.
const OPENING_ROUTES = {
  "GET /games": () => ({ status: 200, data: GAMES }),
  "GET /wow/server-status?region=us": () => ({ status: 200, data: liveStatus() }),
  "GET /wow/map-captures": () => ({ status: 200, data: { captures: [] } }),
};

const SIGN_IN_REFRESH = "POST /auth/mobile/refresh";

/** `serve` answers a call with no route by a quiet 404: the ones asked for here are recorded, so the check after the test sees them. */
function served(routes: Record<string, FakeRoute>): Record<string, FakeRoute> {
  return new Proxy(routes, {
    get(target, key: string) {
      if (!(key in target) && key !== SIGN_IN_REFRESH) recordUnmockedFetch(key);
      return target[key];
    },
  });
}

/** For a test that isn't about prices but opens a page that asks for them: an auction house with nothing listed. */
export function serveEmptyPrices(): void {
  serve(
    served({
      ...OPENING_ROUTES,
      "GET /wow/prices": () => ({ status: 200, data: priceList([]) }),
      "GET /wow/prices/refresh": () => ({ status: 200, data: refreshState() }),
    }),
  );
}

/** For a test that saves a selected character but isn't about its sheet. */
export function serveTestCharacter(slug: string): void {
  serve(served({ ...OPENING_ROUTES, [`GET /wow/characters/${slug}`]: () => ({ status: 200, data: testCharacter(testCharacterSections()) }) }));
}
