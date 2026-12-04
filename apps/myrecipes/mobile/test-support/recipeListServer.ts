import { accessTokenLasting } from "@platform/mobile/test-support/accessTokenLasting";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { tokens } from "@platform/mobile/test-support/storedSession";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";

const LIFETIME_SECONDS = 30 * 60;

const SOUP = {
  id: "r1",
  title: "Tomato soup",
  description: null,
  version_count: 1,
  latest_version_number: 1,
  owner_display_name: "Me",
};

/**
 * Sign-in, refresh and a one-recipe list as the backend answers them. Anyone may read the list: only an
 * access token still accepted says it's yours, and one that's missing or expired gets a stranger's view
 * with a 200, never a 401.
 */
export function recipeListServer() {
  let accepted: string | null = null;
  let issued = 0;
  let sent: SentRequest[] = [];
  let isSignInOver = false;
  const bearerToken = (request: SentRequest | undefined) => request?.authorization?.replace(/^Bearer /, "") ?? null;
  const signIn = () => {
    issued += 1;
    accepted = accessTokenLasting(LIFETIME_SECONDS, `a${issued}`);
    return { status: 200, data: { ...tokens(issued), access_token: accepted } };
  };
  sent = serve({
    "POST /auth/mobile/login": signIn,
    "POST /auth/mobile/refresh": () => (isSignInOver ? { status: 401, data: { detail: "refresh_invalid" } } : signIn()),
    "GET /recipes": () => {
      const isMine = accepted !== null && bearerToken(sent.at(-1)) === accepted;
      const recipe = { ...SOUP, is_owner: isMine, best_rating: null, last_cooked_at: isMine ? "2026-11-11T12:00:00Z" : null };
      return { status: 200, data: { items: [recipe], total: 1, has_more: false, next_cursor: null } };
    },
  });
  return {
    lifetimeSeconds: LIFETIME_SECONDS,
    accepted: () => accepted,
    expire: () => {
      accepted = null;
    },
    /** From now on a renewal is refused: the server has ended the sign-in. */
    endSignIn: () => {
      accepted = null;
      isSignInOver = true;
    },
    /** The access token each ask for the list carried, oldest first. */
    listTokens: () => sent.filter(({ route }) => route === "GET /recipes").map(bearerToken),
  };
}
