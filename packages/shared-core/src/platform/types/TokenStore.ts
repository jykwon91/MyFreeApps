import type { SignInRenewalNeed } from "./SignInRenewalNeed";

/**
 * Where the session JWT lives. Synchronous because `useIsAuthenticated` reads it
 * through `useSyncExternalStore`; a platform with asynchronous storage hydrates
 * it into memory before configuring.
 */
export interface TokenStore {
  /** Must not throw: unavailable storage reads as signed out. */
  get(): string | null;
  /**
   * Throws if the token can't be kept, so a sign-in fails visibly rather than
   * reporting success and then reading as signed out.
   */
  set(token: string): void;
  /**
   * Must not throw: unavailable storage has nothing to clear. Called when the user must
   * sign in again, so a platform with `refreshSession` drops its refresh token here too.
   * Otherwise the next rejected request would quietly restore the session.
   */
  clear(): void;
  /**
   * Says whether the sign-in has to be renewed before a request goes out. May wait for the stored sign-in
   * to be read first. An endpoint anyone may read answers a missing or expired token as a stranger, so no
   * 401 would ask for the renewal. Leave it out where `get` is always current. Only asked of a platform
   * with `refreshSession`.
   */
  renewalNeed?(): Promise<SignInRenewalNeed>;
}
