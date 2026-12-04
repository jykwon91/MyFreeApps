import type { SessionState } from "../types/SessionState";

/** The account signed in, in this state of the session, or null when nobody is. */
export function signedInEmailIn(state: SessionState): string | null {
  return state.status === "signedIn" ? state.email : null;
}
