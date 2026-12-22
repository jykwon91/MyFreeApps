import type { Ref } from "react";
import type { TurnstileChallengeHandle } from "./TurnstileChallengeHandle";

export interface TurnstileChallengeProps {
  /** The app's public Turnstile site key. Empty turns the check off, as in development and tests: nothing renders. */
  siteKey: string;
  /**
   * The app's website, which the check's page is loaded as, so Cloudflare sees a hostname the site key allows.
   * Only this page and challenges.cloudflare.com load inside the check; any other link opens in the browser.
   */
  baseUrl: string;
  /** The form the token is for (Cloudflare's widget action), for a backend that only accepts a token minted for it. */
  action?: string;
  onToken: (token: string) => void;
  /** The token is gone (expired, timed out, or the check failed), so a submit now would be refused. */
  onExpire: () => void;
  /** Why the last submit didn't get past the check, shown under it until it's done again. */
  error?: string;
  /**
   * Fold the check into one "Check done" line while a token is held, and open it again when the token expires,
   * errors or is reset. For a screen where the check sits beside something that needs the room, such as a keyboard.
   */
  collapseWhenDone?: boolean;
  /** Exposes `reset()`. `useTurnstileChallenge` wires this for you. */
  ref?: Ref<TurnstileChallengeHandle>;
}
