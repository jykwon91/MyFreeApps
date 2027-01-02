import type { MobileSession } from "@platform/mobile";

/** Who is signed in, `null` when nobody, `undefined` while that isn't known yet (the stored session is being read). */
function accountOf(session: Pick<MobileSession, "getState">): string | null | undefined {
  const state = session.getState();
  if (state.status === "signedIn") return state.email;
  return state.status === "signedOut" ? null : undefined;
}

/**
 * Calls `onLeft` when the account the phone was signed in as is gone: signed out, ended by the server (an expired
 * session), deleted, or replaced by another account. A reminder belongs to the account that logged the visit, so it must
 * not outlive it, and a forced sign-out never passes through the Sign out button. Returns the unsubscribe.
 */
export function watchAccountForReminder(session: Pick<MobileSession, "getState" | "subscribe">, onLeft: () => void): () => void {
  let previous = accountOf(session);
  return session.subscribe(() => {
    const current = accountOf(session);
    const left = typeof previous === "string" && current !== undefined && current !== previous;
    previous = current === undefined ? previous : current;
    if (left) onLeft();
  });
}
