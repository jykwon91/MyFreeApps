import { TURNSTILE_TOKEN_MAX_AGE_MS } from "../constants/turnstile";
import { isStaleTurnstileToken } from "../utils/isStaleTurnstileToken";

describe("isStaleTurnstileToken", () => {
  it("is fresh until it reaches the limit, then stale", () => {
    expect(isStaleTurnstileToken(1000, 1000 + TURNSTILE_TOKEN_MAX_AGE_MS - 1)).toBe(false);
    expect(isStaleTurnstileToken(1000, 1000 + TURNSTILE_TOKEN_MAX_AGE_MS)).toBe(true);
  });

  it("stays inside Cloudflare's 300 s lifetime", () => {
    expect(TURNSTILE_TOKEN_MAX_AGE_MS).toBeLessThan(300_000);
  });
});
