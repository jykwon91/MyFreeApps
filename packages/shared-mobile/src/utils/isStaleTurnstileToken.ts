import { TURNSTILE_TOKEN_MAX_AGE_MS } from "../constants/turnstile";

/** Whether a token that arrived at `arrivedAt` (epoch ms) is old enough that Cloudflare will refuse it. */
export function isStaleTurnstileToken(arrivedAt: number, now: number): boolean {
  return now - arrivedAt >= TURNSTILE_TOKEN_MAX_AGE_MS;
}
