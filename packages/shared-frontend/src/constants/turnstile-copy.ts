/** What the Turnstile check says when Cloudflare's widget can't load or errors, so Send isn't a silent dead end. */
export const TURNSTILE_COPY = {
  failed: "The check could not load. Check your connection.",
  retry: "Try again",
} as const;
