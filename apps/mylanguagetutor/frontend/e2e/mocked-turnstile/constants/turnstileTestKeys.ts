/**
 * Cloudflare's published Turnstile TEST site key, which always passes
 * (https://developers.cloudflare.com/turnstile/troubleshooting/testing/). Not a secret and not ours.
 * This suite stubs the API, so nothing here verifies a token; the matching always-pass test secret
 * (1x0000000000000000000000000000000AA) is what a backend started for a full-stack run would take.
 */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";

/** The token that key always hands out. */
export const TURNSTILE_ALWAYS_PASS_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

/** Cloudflare's widget script, which the page loads from here. */
export const TURNSTILE_SCRIPT = /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/;
