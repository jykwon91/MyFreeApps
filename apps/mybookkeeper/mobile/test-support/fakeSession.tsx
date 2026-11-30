import { SessionContext } from "@platform/mobile/src/auth/SessionContext";
import type { MobileSession } from "@platform/mobile/src/types/MobileSession";

const SIGNED_IN = { status: "signedIn" };

/** A signed-in session whose sign out is `signOut`, for screens that offer one. */
export function withFakeSession(element: React.ReactElement, signOut: jest.Mock = jest.fn().mockResolvedValue({ serverReached: true })): React.ReactElement {
  const session = { signOut, getState: () => SIGNED_IN, subscribe: () => () => {} } as unknown as MobileSession;
  return <SessionContext.Provider value={session}>{element}</SessionContext.Provider>;
}
