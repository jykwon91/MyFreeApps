/**
 * The Turnstile check that gates starting a conversation (``POST /sessions``). Each platform
 * passes its own check's state: the website's ``useTurnstileToken`` and the phone's
 * ``useTurnstileChallenge`` both fit.
 */
export interface SessionCaptcha {
  /** The current single-use token; empty until the check is done, and again once spent or expired. */
  token: string;
  /** Done, or not needed: an app built with no site key sends no token. */
  isReady: boolean;
  /** Starts a fresh check. The server spends a token even when it then refuses the request. */
  reset: () => void;
}
