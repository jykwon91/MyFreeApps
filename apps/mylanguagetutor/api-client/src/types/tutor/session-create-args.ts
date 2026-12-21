import type { SessionCreate } from "./session-create";

/** Argument of the create-session mutation. */
export interface SessionCreateArgs {
  body: SessionCreate;
  /** Turnstile token for ``X-Turnstile-Token``; empty when the app has no site key. */
  turnstileToken: string;
}
