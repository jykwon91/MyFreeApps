import { SessionContext } from "@platform/mobile/src/auth/SessionContext";
import type { MobileSession } from "@platform/mobile/src/types/MobileSession";

/** A signed-in session whose sign out is `signOut`, for screens that offer one or show who's signed in. */
export function withFakeSession(
  element: React.ReactElement,
  signOut: jest.Mock = jest.fn().mockResolvedValue({ serverReached: true }),
  email = "me@example.com",
): React.ReactElement {
  // One object, as a component subscribed to the session re-renders whenever it's handed a new one.
  const state = { status: "signedIn", email, sessionId: "s" };
  const session = { signOut, getState: () => state, subscribe: () => () => {} } as unknown as MobileSession;
  return <SessionContext.Provider value={session}>{element}</SessionContext.Provider>;
}
