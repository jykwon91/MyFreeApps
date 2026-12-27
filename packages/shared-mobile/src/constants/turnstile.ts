/** Where Cloudflare serves the widget from. The only origin, besides the app's own page, the check may load. */
/** Cloudflare's own rule for a widget action: letters, digits, "_" and "-", at most 32 characters. */
export const TURNSTILE_ACTION_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

/** Explicit rendering, so the page renders the widget itself once the script has loaded. */
export const TURNSTILE_SCRIPT_URL = `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`;

/** The page's own inline script is the only other script it runs; it frames nothing but the widget. */
export const TURNSTILE_PAGE_CSP = [
  `script-src 'unsafe-inline' ${TURNSTILE_ORIGIN}`,
  `frame-src ${TURNSTILE_ORIGIN}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/** Cloudflare's tokens are up to 2048 characters; anything longer isn't one. */
export const TURNSTILE_TOKEN_MAX_LENGTH = 2048;

/**
 * Cloudflare tokens expire after 300 s. A token older than this is treated as expired, so one the widget never got to report as
 * expired (iOS suspends the page's JavaScript while the app is in the background) isn't sent and refused.
 */
export const TURNSTILE_TOKEN_MAX_AGE_MS = 290_000;

/** The widget's "normal" size is 300 by 65, plus a little room. */
export const TURNSTILE_FRAME_HEIGHT = 72;
export const TURNSTILE_FRAME_WIDTH = 300;

export const TURNSTILE_COPY = {
  label: "Security check",
  done: "Check done",
  reopened: "The security check needs doing again.",
  loading: "Loading the security check",
  failed: "The security check couldn't load. Check your connection, then try again.",
  clockWrong: "The security check failed because this phone's date or time is off. Set them automatically in Settings, then try again.",
  retry: "Try the check again",
  required: "Complete the security check first.",
} as const;

/**
 * Client-side error codes the widget gets past on screen (Cloudflare marks them "Retry: Yes"; the widget's default
 * `retry: "auto"` tries again or falls back to its checkbox). The iframe failing to load (200500) is left out: the
 * frame would sit empty with nothing said, so the app explains it and offers its own retry. Every other code, such
 * as a wrong or disabled site key or an unauthorized hostname, leaves the widget stuck.
 * https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/
 */
export const TURNSTILE_SELF_RETRYING_ERROR_CODES: readonly string[] = ["110600", "110620"];
export const TURNSTILE_SELF_RETRYING_ERROR_PREFIXES: readonly string[] = ["300", "600"];

/**
 * Codes the check's own page reports when the widget's frame never comes up, which Cloudflare doesn't: the phone is
 * offline, or nothing came back within the timeout (a token, or the checkbox showing, ends the wait).
 */
export const TURNSTILE_OFFLINE_ERROR_CODE = "offline";
export const TURNSTILE_TIMEOUT_ERROR_CODE = "load_timeout";
export const TURNSTILE_LOAD_TIMEOUT_MS = 30_000;

/** The phone's clock is wrong, which only the person can fix. */
export const TURNSTILE_CLOCK_ERROR_CODE = "200100";
